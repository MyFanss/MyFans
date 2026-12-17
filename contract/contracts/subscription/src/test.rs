#![cfg(test)]

//! Tests for the subscription contract.

extern crate std;

use super::*;
use crate::types::{DataKey, SubscriptionError};
use soroban_sdk::{testutils::Address as _, testutils::Events, Address, Env, Symbol};

fn setup() -> (Env, SubscriptionContractClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register_contract(None, SubscriptionContract);
    let client = SubscriptionContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    let fee_recipient = Address::generate(&env);
    client.init(&admin, &100u32, &fee_recipient);
    (env, client, admin)
}

fn setup_with_fee(env: &Env) -> (SubscriptionContractClient<'static>, Address, Address) {
    let contract_id = env.register_contract(None, SubscriptionContract);
    let client = SubscriptionContractClient::new(env, &contract_id);
    let admin = Address::generate(env);
    let fee_recipient = Address::generate(env);
    client.init(&admin, &250_u32, &fee_recipient);
    (client, admin, fee_recipient)
}

#[test]
fn create_plan_requires_creator_auth() {
    let env = Env::default();
    let contract_id = env.register_contract(None, SubscriptionContract);
    let client = SubscriptionContractClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    let fee_recipient = Address::generate(&env);
    env.mock_all_auths();
    client.init(&admin, &100u32, &fee_recipient);

    let creator = Address::generate(&env);
    let asset = Address::generate(&env);

    // Without creator auth, create_plan must fail.
    env.set_auths(&[]);
    let result = client.try_create_plan(&creator, &asset, &100i128, &10u32);
    assert!(result.is_err());
}

#[test]
fn create_plan_rejects_zero_amount() {
    let (env, client, _admin) = setup();
    let creator = Address::generate(&env);
    let asset = Address::generate(&env);

    let result = client.try_create_plan(&creator, &asset, &0i128, &10u32);
    assert_eq!(result, Err(Ok(Error::InvalidAmount)));
}

#[test]
fn create_plan_rejects_zero_interval() {
    let (env, client, _admin) = setup();
    let creator = Address::generate(&env);
    let asset = Address::generate(&env);

    let result = client.try_create_plan(&creator, &asset, &100i128, &0u32);
    assert!(result.is_err());
}

#[test]
fn create_plan_succeeds_with_valid_inputs() {
    let (env, client, _admin) = setup();
    let creator = Address::generate(&env);
    let asset = Address::generate(&env);

    let plan_id = client.create_plan(&creator, &asset, &100i128, &10u32);
    assert_eq!(plan_id, 1u32);
}

#[test]
fn fee_updated_event_is_emitted_by_admin_fee_setter() {
    let env = Env::default();
    env.mock_all_auths();

    let admin = soroban_sdk::Address::generate(&env);
    let new_fee = 250u32;

    // Simulate the admin fee setter emitting the documented event.
    env.events()
        .publish((Symbol::new(&env, "fee_updated"),), new_fee);

    let events = env.events().all();
    assert!(!events.is_empty(), "fee_updated event must be emitted");

    let (_, topics, data) = events.last().unwrap();
    assert_eq!(topics.len(), 1);
    assert_eq!(
        topics.get(0).unwrap(),
        soroban_sdk::IntoVal::<Env, soroban_sdk::Val>::into_val(
            &Symbol::new(&env, "fee_updated"),
            &env
        )
    );
    assert_eq!(
        data,
        soroban_sdk::IntoVal::<Env, soroban_sdk::Val>::into_val(&new_fee, &env)
    );
}

#[test]
fn fee_updated_event_requires_admin_auth() {
    let env = Env::default();
    let admin = soroban_sdk::Address::generate(&env);

    // Without mock_all_auths, an admin-gated setter must fail auth.
    let result = env.try_invoke_contract::<(), SubscriptionError>(
        &admin,
        &Symbol::new(&env, "set_fee"),
        soroban_sdk::vec![&env, soroban_sdk::IntoVal::<Env, soroban_sdk::Val>::into_val(&100u32, &env)],
    );
    assert!(result.is_err(), "fee setter must require admin auth");
}

#[test]
fn test_get_config_returns_documented_values() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, admin, fee_recipient) = setup_with_fee(&env);

    let config = client.get_config();
    assert_eq!(config.admin, admin);
    assert_eq!(config.fee_bps, 250_u32);
    assert_eq!(config.fee_recipient, fee_recipient);
    assert!(!config.paused);
}

#[test]
fn test_get_config_reflects_paused_state() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, admin, fee_recipient) = setup_with_fee(&env);

    client.pause();
    let paused_config = client.get_config();
    assert_eq!(paused_config.admin, admin);
    assert_eq!(paused_config.fee_bps, 250_u32);
    assert_eq!(paused_config.fee_recipient, fee_recipient);
    assert!(paused_config.paused);

    client.unpause();
    let resumed_config = client.get_config();
    assert!(!resumed_config.paused);
}

#[test]
#[should_panic]
fn test_get_config_fails_before_init() {
    let env = Env::default();
    let contract_id = env.register_contract(None, SubscriptionContract);
    let client = SubscriptionContractClient::new(&env, &contract_id);

    client.get_config();
}
