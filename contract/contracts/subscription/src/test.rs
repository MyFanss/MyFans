//! Tests for the subscription contract.

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env};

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
