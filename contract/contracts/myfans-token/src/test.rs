#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, String};

#[test]
fn test_initialize_sets_metadata_and_admin() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, MyFansToken);
    let client = MyFansTokenClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let name = String::from_str(&env, "MyFans Token");
    let symbol = String::from_str(&env, "MYFANS");
    let decimals: u32 = 7;

    client.initialize(&admin, &name, &symbol, &decimals);

    assert_eq!(client.name(), name);
    assert_eq!(client.symbol(), symbol);
    assert_eq!(client.decimals(), decimals);
    assert_eq!(client.admin(), admin);
}
