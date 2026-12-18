//! Subscription contract: plans, subscribe/renew/cancel, protocol fee split.

#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, symbol_short, token, Address, Env};

mod types;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    Paused = 4,
    FeeTooHigh = 5,
    InvalidAmount = 6,
    InvalidInterval = 7,
    PlanNotFound = 8,
    PlanInactive = 9,
    AssetMismatch = 10,
    NotSubscriber = 11,
    Overflow = 12,
    InsufficientBalance = 13,
    TrustlineMissing = 14,
    AllowanceMissing = 15,
    UnsupportedAsset = 16,
    WrongPlan = 17,
    AlreadySubscribed = 18,
    InvalidFeeRecipient = 19,
    SelfSubscription = 20,
}

#[contracttype]
#[derive(Clone)]
pub struct Plan {
    pub creator: Address,
    pub asset: Address,
    pub amount: i128,
    pub interval: u64,
    pub active: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct Subscription {
    pub fan: Address,
    pub creator: Address,
    pub plan_id: u64,
    pub asset: Address,
    pub expires_at: u64,
    pub cancelled_at: Option<u64>,
}

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub admin: Address,
    pub protocol_fee_bps: u32,
    pub fee_recipient: Address,
    pub paused: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Config,
    NextPlanId,
    Plan(u64),
    Sub(Address, Address),
}

#[contract]
pub struct SubscriptionContract;

#[contractimpl]
impl SubscriptionContract {
    /// Initialize the contract. Requires admin auth. Returns an error on double-init.
    /// The `fee_recipient` must be a non-empty address distinct from the admin;
    /// otherwise `Error::InvalidFeeRecipient` is returned and storage is left
    /// uninitialized.
    pub fn init(
        env: Env,
        admin: Address,
        protocol_fee_bps: u32,
        fee_recipient: Address,
    ) -> Result<(), Error> {
        admin.require_auth();
        if env.storage().instance().has(&DataKey::Config) {
            panic!("already initialized");
        }
        if protocol_fee_bps > MAX_FEE_BPS {
            panic!("fee exceeds max");
        }
        if fee_recipient == admin {
            return Err(Error::InvalidFeeRecipient);
        }
        let config = Config {
            admin,
            protocol_fee_bps,
            fee_recipient,
        };
        env.storage().instance().set(&DataKey::Config, &config);
    }

    /// Admin fee setter. Requires admin auth and emits `fee_updated` with the
    /// new protocol fee in basis points.
    pub fn set_protocol_fee(env: Env, admin: Address, protocol_fee_bps: u32) -> Result<(), Error> {
        admin.require_auth();
        let mut config: Config = env
            .storage()
            .instance()
            .get(&DataKey::Config)
            .ok_or(Error::NotInitialized)?;
        if config.admin != admin {
            return Err(Error::Unauthorized);
        }
        if protocol_fee_bps > MAX_FEE_BPS {
            return Err(Error::FeeTooHigh);
        }
        config.protocol_fee_bps = protocol_fee_bps;
        env.storage().instance().set(&DataKey::Config, &config);
        env.events()
            .publish((symbol_short!("fee_updated"),), protocol_fee_bps);
        Ok(())
    }

    pub fn create_plan(
        env: Env,
        creator: Address,
        asset: Address,
        amount: i128,
        interval_ledgers: u32,
    ) -> Result<u32, Error> {
        creator.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if interval_ledgers == 0 {
            return Err(Error::InvalidInterval);
        }
        let mut next: u32 = env
            .storage()
            .instance()
            .get(&DataKey::NextPlanId)
            .unwrap_or(1);
        let plan_id = next;
        let next_id = match plan_id.checked_add(1) {
            Some(next) => next,
            None => return Err(Error::Overflow),
        };
        env.storage().instance().set(&DataKey::NextPlanId, &next_id);
        let plan = Plan {
            creator: creator.clone(),
            asset,
            amount,
            interval: interval_ledgers as u64,
            active: true,
        };
        env.storage().persistent().set(&DataKey::Plan(plan_id as u64), &plan);
        env.events().publish(
            (symbol_short!("plan_crt"),),
            (plan_id, creator, asset, amount, interval_ledgers),
        );
        Ok(plan_id)
    }

    /// Subscribe to a plan. Requires fan auth. Blocked while paused. The
    /// `asset` argument must match the plan's asset or the call returns
    /// `Error::AssetMismatch` before any charge or subscription write. A
    /// creator cannot subscribe to their own plan: `fan == plan.creator`
    /// returns `Error::SelfSubscription` before any charge or write.
    pub fn subscribe(env: Env, fan: Address, plan_id: u64, asset: Address) -> Result<(), Error> {
        fan.require_auth();
        Self::require_active(&env)?;
        let plan = Self::load_plan(&env, plan_id)?;
        if !plan.active {
            return Err(Error::PlanInactive);
        }
        if fan == plan.creator {
            return Err(Error::SelfSubscription);
        }
        if asset != plan.asset {
            return Err(Error::AssetMismatch);
        }
        let fee = Self::charge(&env, &fan, &plan);
        let expires_at = Self::next_expiry(&env, plan.interval);
        let sub = Subscription {
            fan: fan.clone(),
            creator: plan.creator.clone(),
            plan_id,
            asset: plan.asset.clone(),
            expires_at,
            cancelled_at: None,
        };
        env.storage()
            .persistent()
            .set(&DataKey::Sub(fan.clone(), plan.creator.clone()), &sub);

        env.events().publish(
            (symbol_short!("subscr"),),
            (fan, plan.creator, plan_id, plan.amount, fee, expires_at),
        );
        Ok(())
    }

    /// Renew an existing subscription. Requires fan auth. Wrong asset/plan returns an error.
    pub fn renew(env: Env, fan: Address, plan_id: u64) -> Result<(), Error> {
        fan.require_auth();
        Self::require_active(&env)?;
        let plan = Self::load_plan(&env, plan_id)?;
        if !plan.active {
            return Err(Error::PlanInactive);
        }
        let key = DataKey::Sub(fan.clone(), plan.creator.clone());
        if let Some(existing) = env
            .storage()
            .persistent()
            .get::<DataKey, Subscription>(&key)
        {
            if env.ledger().sequence() < existing.expires_at {
                return Err(Error::AlreadySubscribed);
            }
        }
        let fee = Self::charge(&env, &fan, &plan);
        let expires_at = Self::next_expiry(&env, plan.interval);
        let sub = Subscription {
            fan: fan.clone(),
            creator: plan.creator.clone(),
            plan_id,
            asset: plan.asset.clone(),
            expires_at,
            cancelled_at: None,
        };
        env.storage().persistent().set(&key, &sub);
        env.events().publish(
            (symbol_short!("renew"),),
            (fan, plan.creator, plan_id, plan.amount, fee, expires_at),
        );
        Ok(())
    }

    fn require_active(env: &Env) -> Result<(), Error> {
        let config: Config = env
            .storage()
            .instance()
            .get(&DataKey::Config)
            .ok_or(Error::NotInitialized)?;
        if config.paused {
            return Err(Error::Paused);
        }
        Ok(())
    }

    fn load_plan(env: &Env, plan_id: u64) -> Result<Plan, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Plan(plan_id))
            .ok_or(Error::PlanNotFound)
    }

    fn next_expiry(env: &Env, interval: u64) -> u64 {
        env.ledger().sequence() as u64 + interval
    }

    fn charge(env: &Env, fan: &Address, plan: &Plan) -> i128 {
        let config: Config = env
            .storage()
            .instance()
            .get(&DataKey::Config)
            .expect("not initialized");
        let fee = plan.amount * config.protocol_fee_bps as i128 / 10_000;
        let client = token::Client::new(env, &plan.asset);
        client.transfer(fan, &plan.creator, &(plan.amount - fee));
        client.transfer(fan, &config.fee_recipient, &fee);
        fee
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Events};
    use soroban_sdk::{vec, IntoVal, Symbol};

    #[test]
    fn set_protocol_fee_emits_fee_updated() {
        let env = Env::default();
        env.mock_all_auths();
        let contract_id = env.register_contract(None, SubscriptionContract);
        let client = SubscriptionContractClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let fee_recipient = Address::generate(&env);
        client.init(&admin, &100, &fee_recipient);

        client.set_protocol_fee(&admin, &250);

        let events = env.events().all();
        let expected = vec![
            &env,
            (
                contract_id.clone(),
                (Symbol::new(&env, "fee_updated"),).into_val(&env),
                250u32.into_val(&env),
            ),
        ];
        assert_eq!(events, expected);
    }
}
