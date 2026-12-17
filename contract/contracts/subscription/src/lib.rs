//! Subscription contract: plans, subscribe/renew/cancel, protocol fee split.

#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, token, Address, Env};

mod types;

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
    AlreadySubscribed = 15,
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

        Self::require_active(&env)?;
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
    pub fn create_plan(
        env: Env,
        creator: Address,
        asset: Address,
        amount: i128,
        interval_ledgers: u32,
    ) -> u32 {
        creator.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        }
        if interval_ledgers == 0 {
            panic!("interval must be positive");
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
            interval,
            active: true,
        };
        env.storage().persistent().set(&DataKey::Plan(plan_id), &plan);
        env.storage()
            .instance()
            .set(&DataKey::NextPlanId, &next_id);

        env.events().publish(
            (symbol_short!("plan_crt"),),
            (plan_id, creator, asset, amount, interval),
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
        let key = DataKey::Subscription(fan.clone(), plan.creator.clone());
        if let Some(existing) = env
            .storage()
            .persistent()
            .get::<DataKey, Subscription>(&key)
        {
            if env.ledger().sequence() < existing.end_ledger {
                return Err(Error::AlreadySubscribed);
            }
        }
        let start_ledger = env.ledger().sequence();
        let end_ledger = start_ledger
            .checked_add(plan.interval_ledge
        }
        let key = DataKey::Subscription(fan.clone(), creator.clone());
        if let Some(existing) = env
            .storage()
            .persistent()
            .get::<DataKey, Subscription>(&key)
        {
            if env.ledger().sequence() < existing.end_ledger {
                return Err(Error::AlreadySubscribed);
            }
        }
        let start_ledger = env.ledger().sequence();
        let end_ledger = start_ledger
            .checked_add(plan.interval_ledgers)
            .ok_or(Error::Overflow)?;
        let fee = Self::charge(&env, &fan, &plan);
        let sub = Subscription {
            fan: fan.clone(),
            creator: creator.clone(),
            plan_id,
            start_ledger,
            end_ledger,
        };
        env.storage().persistent().set(&key, &sub);
        env.events().publish(
            ("sub", "created"),
            (fan, creator, plan_id, plan.amount, fee, start_ledger, end_ledger),
        );
        Ok(())
    }

    pub fn renew(env: Env, fan: Address, creator: Address, plan_id: u32) -> Result<(), Error> {
        fan.require_auth();
        let plan = Self::load_plan(&env, plan_id);
        if plan.creator != creator {
            panic!("creator mismatch");
        }
        let mut sub: Subscription = env
            .storage()
            .persistent()
            .get(&DataKey::Subscription(fan.clone(), creator.clone

/* … truncated 1149 chars — edit only what you need near the top … */

#[cfg(test)]
mod pause_tests {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn pause_requires_admin_auth_and_leaves_storage_unchanged_on_unauthorized_call() {
        let env = Env::default();
        let admin = Address::generate(&env);
        let fee_recipient = Address::generate(&env);
        let attacker = Address::generate(&env);

        env.mock_all_auths();
        SubscriptionContract::init(&env, admin.clone(), 100, fee_recipient).unwrap();

        let before: Config = env.storage().instance().get(&DataKey::Config).unwrap();
        assert!(!before.paused);

        // Unauthorized caller: no auth mocked for `attacker`.
        env.set_auths(&[]);
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            SubscriptionContract::pause(&env, attacker.clone());
        }));
        assert!(result.is_err(), "pause must require admin auth");

        let after: Config = env.storage().instance().get(&DataKey::Config).unwrap();
        assert_eq!(after.paused, before.paused);
        assert_eq!(after.admin, before.admin);
        assert_eq!(after.protocol_fee_bps, before.protocol_fee_bps);
        assert_eq!(after.fee_recipient, before.fee_recipient);

        // Authorized admin call flips paused to true.
        env.mock_all_auths();
        SubscriptionContract::pause(&env, admin.clone());
        let paused: Config = env.storage().instance().get(&DataKey::Config).unwrap();
        assert!(paused.paused);
    }
}
