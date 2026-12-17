//! Tests for the MyFans token contract.

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, String};

fn setup(env: &Env) -> (MyFansTokenClient<'_>, Address) {
    let contract_id = env.register_contract(None, MyFansToken);
    let client = MyFansTokenClient::new(env, &contract_id);
    let admin = Address::generate(env);
    env.mock_all_auths();
    client.initialize(
        &admin,
        &String::from_str(env, "MyFans Token"),
        &String::from_str(env, "MFT"),
        &7u32,
    );
    (client, admin)
}

#[test]
fn test_mint_admin_increases_balance() {
    let env = Env::default();
    let (client, _admin) = setup(&env);
    let to = Address::generate(&env);

    client.mint(&to, &1_000i128);

    assert_eq!(client.balance(&to), 1_000i128);
    assert_eq!(client.total_supply(), 1_000i128);
}

#[test]
#[should_panic]
fn test_mint_non_admin_fails() {
    let env = Env::default();
    let contract_id = env.register_contract(None, MyFansToken);
    let client = MyFansTokenClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    let to = Address::generate(&env);

    env.mock_all_auths();
    client.initialize(
        &admin,
        &String::from_str(&env, "MyFans Token"),
        &String::from_str(&env, "MFT"),
        &7u32,
    );

    // Only the admin may mint; a non-admin caller must be rejected.
    env.set_auths(&[]);
    client.mint(&to, &1_000i128);
}
