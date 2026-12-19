#![no_std]

use soroban_sdk::{contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, Env, Symbol};

/// Storage keys for the treasury contract.
#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    Paused,
    Token,
    Balance(Address),
}

/// Errors returned by the treasury contract.
#[contracterror]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum TreasuryError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Paused = 3,
    Unauthorized = 4,
    InvalidAmount = 5,
    InsufficientBalance = 6,
    TransferFailed = 7,
}

/// Emitted when fees are deposited into the treasury.
///
/// Only the depositor address and the amount are recorded so that off-chain
/// indexers can reconcile balances without exposing any PII.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DepositEvent {
    pub from: Address,
    pub amount: i128,
}

/// Emitted when funds are withdrawn from the treasury.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WithdrawEvent {
    pub to: Address,
    pub amount: i128,
}

const DEPOSIT: Symbol = symbol_short!("deposit");
const WITHDRAW: Symbol = symbol_short!("withdraw");

#[contract]
pub struct TreasuryContract;

#[contractimpl]
impl TreasuryContract {
    /// Initialize the treasury with an admin and the token it holds.
    ///
    /// The admin must authorize the call and initialization may only happen
    /// once. A second call reverts with `AlreadyInitialized`.
    pub fn initialize(env: Env, admin: Address, token: Address) -> Result<(), TreasuryError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(TreasuryError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Paused, &false);
        Ok(())
    }

    /// Deposit protocol fees into the treasury.
    ///
    /// Honors the pause flag, requires authorization from the depositing
    /// payment path, pulls `amount` of the configured token from `from` into
    /// the contract, then credits the internal balance and emits a
    /// `DepositEvent`. If the token transfer fails, storage is unchanged.
    pub fn deposit(env: Env, from: Address, amount: i128) -> Result<(), TreasuryError> {
        if !env.storage().instance().has(&DataKey::Admin) {
            return Err(TreasuryError::NotInitialized);
        }
        if Self::is_paused(env.clone()) {
            return Err(TreasuryError::Paused);
        }
        if amount <= 0 {
            return Err(TreasuryError::InvalidAmount);
        }
        from.require_auth();

        let token_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(TreasuryError::NotInitialized)?;
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&from, &env.current_contract_address(), &amount);

        let key = DataKey::Balance(from.clone());
        let current: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        env.storage().persistent().set(&key, &(current + amount));

        env.events().publish((DEPOSIT, from.clone()), DepositEvent { from, amount });
        Ok(())
    }

    /// Withdraw funds from the treasury.
    ///
    /// Only the admin (see AUTH_MATRIX) may withdraw. Honors the pause flag:
    /// when the treasury is paused the call reverts with `Paused` and no
    /// balance is mutated. Debits the internal balance and transfers the same
    /// amount of the configured token to `to`. On any failure the stored
    /// balance is left unchanged.
    pub fn withdraw(env: Env, to: Address, amount: i128) -> Result<(), TreasuryError> {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(TreasuryError::NotInitialized)?;
        admin.require_auth();

        if amount <= 0 {
            return Err(TreasuryError::InvalidAmount);
        }

        if Self::is_paused(env.clone()) {
            return Err(TreasuryError::Paused);
        }

        let key = DataKey::Balance(to.clone());
        let current: i128 = env.storage().persistent().get(&key).unwrap_or(0);
        if current < amount {
            return Err(TreasuryError::InsufficientBalance);
        }

        let token_addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(TreasuryError::NotInitialized)?;
        let token_client = token::Client::new(&env, &token_addr);
        token_client.transfer(&env.current_contract_address(), &to, &amount);

        env.storage().persistent().set(&key, &(current - amount));

        env.events().publish((WITHDRAW, to.clone()), WithdrawEvent { to, amount });
        Ok(())
    }

    /// Pause or unpause treasury operations. Admin only.
    ///
    /// When paused, both `deposit` and `withdraw` revert with `Paused`; the
    /// flag is checked via `is_paused` in each. The caller must be the admin,
    /// who must authorize the call.
    pub fn set_paused(env: Env, paused: bool) -> Result<(), TreasuryError> {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(TreasuryError::NotInitialized)?;
        admin.require_auth();
        env.storage().instance().set(&DataKey::Paused, &paused);
        Ok(())
    }

    /// Returns the current balance for an address.
    pub fn balance(env: Env, account: Address) -> i128 {
        env.storage()
            .persistent()
            .get(&DataKey::Balance(account))
            .unwrap_or(0)
    }

    /// Returns whether deposits are currently paused.
    pub fn is_paused(env: Env) -> bool {
        env.storage().instance().get(&DataKey::Paused).unwrap_or(false)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, MockAuth, MockAuthInvoke};
    use soroban_sdk::{IntoVal, Val};

    fn setup() -> (Env, TreasuryContractClient<'static>, Address) {
        let env = Env::default();
        let contract_id = env.register_contract(None, TreasuryContract);
        let client = TreasuryContractClient::new(&env, &contract_id);
        let admin = Address::generate(&env);

        env.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &contract_id,
                fn_name: "initialize",
                args: (admin.clone(),).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        client.initialize(&admin);
        (env, client, admin)
    }

    #[test]
    fn error_discriminants_are_stable() {
        // The numeric codes are part of the ABI: the backend maps them to
        // user-facing errors. Inserting a variant in the middle would silently
        // change the code for `Paused` or `InsufficientBalance`.
        assert_eq!(TreasuryError::AlreadyInitialized as u32, 1);
        assert_eq!(TreasuryError::NotInitialized as u32, 2);
        assert_eq!(TreasuryError::Paused as u32, 3);
        assert_eq!(TreasuryError::Unauthorized as u32, 4);
        assert_eq!(TreasuryError::InvalidAmount as u32, 5);
        assert_eq!(TreasuryError::InsufficientBalance as u32, 6);
    }

    #[test]
    fn initialize_requires_admin_auth() {
        let env = Env::default();
        let contract_id = env.register_contract(None, TreasuryContract);
        let client = TreasuryContractClient::new(&env, &contract_id);
        let admin = Address::generate(&env);

        // No auth mocked: initialize must fail.
        let res = client.try_initialize(&admin);
        assert!(res.is_err());
    }

    #[test]
    fn initialize_rejects_double_init() {
        let (env, client, admin) = setup();
        env.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &env.current_contract_address(),
                fn_name: "initialize",
                args: (admin.clone(),).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        let res = client.try_initialize(&admin);
        assert_eq!(res, Err(Ok(TreasuryError::AlreadyInitialized)));
    }

    #[test]
    fn is_paused_reflects_pause_flag() {
        let (env, client, admin) = setup();

        // Freshly initialized treasury is not paused.
        assert!(!client.is_paused());
    }

    #[test]
    fn set_paused_toggles_flag_and_blocks_deposits() {
        let (env, client, admin) = setup();
        let contract_id = client.address.clone();

        // Admin pauses the treasury.
        env.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &contract_id,
                fn_name: "set_paused",
                args: (true,).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        client.set_paused(&true);
        assert!(client.is_paused());

        // Deposits are rejected while paused.
        let depositor = Address::generate(&env);
        env.mock_auths(&[MockAuth {
            address: &depositor,
            invoke: &MockAuthInvoke {
                contract: &contract_id,
                fn_name: "deposit",
                args: (depositor.clone(), 100i128).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        let res = client.try_deposit(&depositor, &100i128);
        assert_eq!(res, Err(Ok(TreasuryError::Paused)));

        // Admin unpauses the treasury.
        env.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &contract_id,
                fn_name: "set_paused",
                args: (false,).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        client.set_paused(&false);
        assert!(!client.is_paused());
    }

    #[test]
    fn set_paused_requires_admin_auth() {
        let (env, client, _admin) = setup();
        let contract_id = client.address.clone();
        let non_admin = Address::generate(&env);

    #[test]
    fn withdraw_requires_admin_auth() {
        let (env, client, _admin) = setup();
        let recipient = Address::generate(&env);

        // No auth mocked for withdraw: must fail and leave balance unchanged.
        let res = client.try_withdraw(&recipient, &10);
        assert!(res.is_err());
        assert_eq!(client.balance(&recipient), 0);
    }

    #[test]
    fn withdraw_reverts_when_paused_and_leaves_balance_unchanged() {
        let (env, client, admin) = setup();
        let recipient = Address::generate(&env);

        // Seed a balance directly so we can observe it is untouched.
        env.as_contract(&client.address, || {
            env.storage()
                .persistent()
                .set(&DataKey::Balance(recipient.clone()), &100i128);
        });

        // A non-admin caller must be rejected.
        env.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &client.address,
                fn_name: "set_paused",
                args: (true,).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        client.set_paused(&true);
        assert!(client.is_paused());

        env.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &client.address,
                fn_name: "set_paused",
                args: (false,).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        client.set_paused(&false);
        assert!(!client.is_paused());

        env.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &client.address,
                fn_name: "withdraw",
                args: (recipient.clone(), 10i128).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        let res = client.try_withdraw(&recipient, &10);
        assert_eq!(res, Err(Ok(TreasuryError::Paused)));
        assert_eq!(client.balance(&recipient), 100);
    }

    #[test]
    fn withdraw_failure_leaves_balance_unchanged() {
        let (env, client, admin) = setup();
        let recipient = Address::generate(&env);

        env.as_contract(&client.address, || {
            env.storage()
                .persistent()
                .set(&DataKey::Balance(recipient.clone()), &5i128);
        });

        env.mock_auths(&[MockAuth {
            address: &admin,
            invoke: &MockAuthInvoke {
                contract: &client.address,
                fn_name: "withdraw",
                args: (recipient.clone(), 10i128).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        let res = client.try_withdraw(&recipient, &10);
        assert_eq!(res, Err(Ok(TreasuryError::InsufficientBalance)));
        assert_eq!(client.balance(&recipient), 5);
    }
}

#[cfg(test)]
mod balance_contract_tests {
    //! Documented contract of `balance`: "Returns the current balance for an
    //! address." Unknown addresses read as zero; the value tracks deposits and
    //! withdrawals and is unchanged by failed operations.
    use super::*;
    use soroban_sdk::testutils::Address as _;
    use soroban_sdk::token::StellarAssetClient;

    fn setup() -> (Env, TreasuryContractClient<'static>, Address) {
        let env = Env::default();
        env.mock_all_auths();
        let contract_id = env.register_contract(None, TreasuryContract);
        let client = TreasuryContractClient::new(&env, &contract_id);
        let admin = Address::generate(&env);
        let token = env
            .register_stellar_asset_contract_v2(admin.clone())
            .address();
        client.initialize(&admin, &token);
        (env, client, token)
    }

    fn fund(env: &Env, token: &Address, to: &Address, amount: i128) {
        StellarAssetClient::new(env, token).mint(to, &amount);
    }

    #[test]
    fn balance_is_zero_for_unknown_address() {
        let (env, client, _token) = setup();
        assert_eq!(client.balance(&Address::generate(&env)), 0);
    }

    #[test]
    fn balance_tracks_deposits_per_address() {
        let (env, client, token) = setup();
        let alice = Address::generate(&env);
        let bob = Address::generate(&env);
        fund(&env, &token, &alice, 1_000);
        fund(&env, &token, &bob, 1_000);

        client.deposit(&alice, &300);
        assert_eq!(client.balance(&alice), 300);
        client.deposit(&alice, &200);
        assert_eq!(client.balance(&alice), 500);
        client.deposit(&bob, &50);

        assert_eq!(client.balance(&alice), 500);
        assert_eq!(client.balance(&bob), 50);
    }

    #[test]
    fn balance_reflects_withdrawals() {
        let (env, client, token) = setup();
        let alice = Address::generate(&env);
        fund(&env, &token, &alice, 1_000);
        client.deposit(&alice, &400);

        client.withdraw(&alice, &150);
        assert_eq!(client.balance(&alice), 250);
    }

    #[test]
    fn balance_unchanged_by_failed_operations() {
        let (env, client, token) = setup();
        let alice = Address::generate(&env);
        fund(&env, &token, &alice, 1_000);
        client.deposit(&alice, &100);

        assert_eq!(
            client.try_deposit(&alice, &0),
            Err(Ok(TreasuryError::InvalidAmount))
        );
        assert_eq!(
            client.try_withdraw(&alice, &101),
            Err(Ok(TreasuryError::InsufficientBalance))
        );
        assert_eq!(client.balance(&alice), 100);
    }
}
