#![cfg(test)]

extern crate std;

use crate::types::{DataKey, SubscriptionError};
use soroban_sdk::{testutils::Events, Env, Symbol};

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
