use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env};

fn setup(env: &Env) -> (SubscriptionContractClient<'static>, Address, Address) {
    let contract_id = env.register_contract(None, SubscriptionContract);
    let client = SubscriptionContractClient::new(env, &contract_id);
    let admin = Address::generate(env);
    let fee_recipient = Address::generate(env);
    client.init(&admin, &250_u32, &fee_recipient);
    (client, admin, fee_recipient)
}

#[test]
fn test_get_config_returns_documented_values() {
    let env = Env::default();
    env.mock_all_auths();
    let (client, admin, fee_recipient) = setup(&env);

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
    let (client, admin, fee_recipient) = setup(&env);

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
