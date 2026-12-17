#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env};

fn setup() -> (Env, TreasuryContractClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, TreasuryContract);
    let client = TreasuryContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    client.initialize(&admin);
    (env, client, admin)
}

#[test]
fn test_deposit_emits_event() {
    let (env, client, _admin) = setup();
    let depositor = Address::generate(&env);
    let amount = 1_000i128;

    client.deposit(&depositor, &amount);

    let events = env.events().all();
    let deposit_event = events
        .iter()
        .find(|e| e.0 == client.address && e.1.first() == Some(soroban_sdk::Symbol::new(&env, "deposit")));
    assert!(deposit_event.is_some(), "deposit must emit a DepositEvent");
}

#[test]
#[should_panic]
fn test_deposit_fails_when_paused() {
    let (env, client, admin) = setup();
    let depositor = Address::generate(&env);

    client.pause(&admin);
    client.deposit(&depositor, &1_000i128);
}

#[test]
#[should_panic]
fn test_deposit_requires_authorization() {
    let env = Env::default();
    let contract_id = env.register_contract(None, TreasuryContract);
    let client = TreasuryContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    client.initialize(&admin);

    let depositor = Address::generate(&env);
    // No mock_all_auths: depositor authorization is required and missing.
    client.deposit(&depositor, &1_000i128);
}
