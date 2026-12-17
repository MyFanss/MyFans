#![cfg(test)]

use crate::types::{split_fee, MAX_FEE_BPS};

#[test]
fn split_fee_returns_fee_and_creator_remainder() {
    let amount: i128 = 10_000;
    let fee_bps: u32 = 250;

    let (fee, remainder) = split_fee(amount, fee_bps);

    assert_eq!(fee, 250);
    assert_eq!(remainder, 9_750);
    assert_eq!(fee + remainder, amount);
}

#[test]
fn split_fee_zero_fee_bps_pays_full_amount_to_creator() {
    let amount: i128 = 1_234;

    let (fee, remainder) = split_fee(amount, 0);

    assert_eq!(fee, 0);
    assert_eq!(remainder, amount);
}

#[test]
fn split_fee_at_max_fee_bps() {
    let amount: i128 = 10_000;

    let (fee, remainder) = split_fee(amount, MAX_FEE_BPS);

    assert_eq!(fee, amount * MAX_FEE_BPS as i128 / 10_000);
    assert_eq!(fee + remainder, amount);
}

#[test]
#[should_panic]
fn split_fee_rejects_fee_bps_above_max() {
    let fee_bps = MAX_FEE_BPS + 1;
    assert!(fee_bps <= MAX_FEE_BPS, "fee_bps must not exceed MAX_FEE_BPS");
    let _ = split_fee(10_000, fee_bps);
}
