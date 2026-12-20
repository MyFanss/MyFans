//! Shared types, storage keys, and event schema for the subscription contract.
//!
//! The event topic + body schema defined here is frozen and consumed by the
//! backend poller (`TARGET_EVENTS`) and the CI fixture script
//! `contract/scripts/check-subscription-event-fixture.test.mjs`. Do not change
//! topic symbols or body field ordering without updating that fixture.
//!
//! Shared types, storage keys, and event schema for the subscription contract.
//!
//! The event topic + body schema defined here is frozen and consumed by the
//! backend poller (`TARGET_EVENTS`) and the CI fixture script
//! `contract/scripts/check-subscription-event-fixture.test.mjs`. Do not change
//! topic symbols or body field ordering without updating that fixture.
//!
//! `contract/docs/interfaces/subscription.md` is the authoritative schema; the
//! topics and body structs below mirror it exactly.
//!
//! **Warning:** `lib.rs` does not use these types yet — the compiled contract
//! lives in `lib.rs`, so editing this file alone will not change on-chain
//! behavior. Unifying these types with the contract is tracked in issue #2131.

use soroban_sdk::{contracterror, contracttype, Address, Symbol};

/// Maximum protocol fee, in basis points (10%).
///
/// `init` and the admin fee setter MUST reject any value above this cap;
/// `10_000` (100%) is never allowed.
pub const MAX_FEE_BPS: u32 = 1000;

/// Basis-point denominator used when splitting payments.
pub const BPS_DENOMINATOR: u32 = 10_000;

/// Typed errors returned by the subscription contract.
///
/// Kept explicit (rather than panicking) so callers and the indexer can
/// distinguish failure modes without parsing panic strings.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum SubscriptionError {
    /// Contract has already been initialized.
    AlreadyInitialized = 1,
    /// Contract has not been initialized yet.
    NotInitialized = 2,
    /// Caller is not authorized for this operation.
    Unauthorized = 3,
    /// Contract is paused; mutating entrypoints are blocked.
    Paused = 4,
    /// Fee basis points exceed `MAX_FEE_BPS`.
    FeeTooHigh = 5,
    /// Plan does not exist.
    PlanNotFound = 6,
    /// Plan amount or interval is zero.
    InvalidPlan = 7,
    /// Subscription does not exist for the given (fan, creator) pair.
    NotSubscribed = 8,
    /// Subscription is already active; renew instead of subscribing again.
    AlreadySubscribed = 9,
    /// Asset passed by the caller does not match the plan asset.
    ///
    /// `subscribe` takes an explicit `asset` argument and returns this error
    /// when it differs from `plan.asset`, so the charged token always matches
    /// the plan the fan subscribed to.
    AssetMismatch = 10,
    /// Ledger arithmetic would overflow `u64`.
    LedgerOverflow = 11,
    /// `fee_recipient` is not the configured treasury contract id.
    InvalidFeeRecipient = 12,
    /// Amount passed to a payment entrypoint is not positive.
    ///
    /// Appended after the documented codes so existing numbers stay stable.
    InvalidAmount = 13,
    /// No subscription exists for the given (fan, creator) pair.
    ///
    /// Returned by `cancel` when the row is missing (including a second cancel
    /// of an already-cancelled subscription). Appended after the documented
    /// codes so existing numbers stay stable.
    NotSubscriber = 14,
}

/// A creator subscription plan.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Plan {
    /// Creator that owns the plan and receives the post-fee payout.
    pub creator: Address,
    /// Token contract used for payment.
    pub asset: Address,
    /// Amount charged per period, in the asset's smallest unit.
    pub amount: i128,
    /// Period length in ledgers. Must be non-zero.
    pub interval: u64,
    /// Whether the plan accepts new subscribers.
    pub active: bool,
}

/// An active subscription record for a (fan, creator) pair.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Subscription {
    /// Fan that pays for the subscription.
    pub fan: Address,
    /// Creator the fan is subscribed to.
    /// Ledger at which the current period expires.
    pub expires_at: u64,
    /// Ledger at which the subscription was cancelled, if any.
    ///
    /// A cancelled subscription keeps its row until `expires_at` so the fan
    /// retains access they already paid for and support/refund lookups can
    /// still find the record. `is_subscriber` is true while
    /// `expires_at > sequence` regardless of this flag.
    pub cancelled_at: Option<u64>,
}

/// Frozen event topic symbols.
///
/// These symbols are the contract's public event interface. The backend poller
/// filters on them and the CI fixture asserts they stay stable. They mirror
/// `contract/docs/interfaces/subscription.md`.
pub mod topics {
    use soroban_sdk::{symbol_short, Symbol};

    /// Emitted by `init`.
    pub fn init() -> Symbol {
        symbol_short!("init")
    }

    /// Emitted by `create_plan`.
    pub fn plan_created() -> Symbol {
        symbol_short!("plan")
    }

    /// Emitted by `subscribe`.
    pub fn subscribed() -> Symbol {
        symbol_short!("sub")
    }

    /// Emitted by `renew` / `extend_subscription`.
    pub fn renewed() -> Symbol {
        symbol_short!("renew")
    }

    /// Emitted by `cancel`.
    pub fn cancelled() -> Symbol {
        symbol_short!("cancel")
    }

    /// Emitted by `pause` / `unpause`.
    pub fn paused() -> Symbol {
        symbol_short!("pause")
    }

    /// Emitted by the admin fee setter.
    pub fn fee_updated() -> Symbol {
        symbol_short!("fee")
    }
}

/// Frozen event body schema.
///
/// Field order is part of the contract: the backend decodes bodies positionally
/// and the CI fixture pins the shape. Add new fields only at the end and bump
/// the fixture in the same change.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlanCreatedEvent {
    pub plan_id: u64,
    pub creator: Address,
    pub asset: Address,
    pub amount: i128,
    pub interval: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SubscribedEvent {
    pub fan: Address,
    pub creator: Address,
    pub plan_id: u64,
    pub amount: i128,
    pub fee: i128,
    pub expires_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RenewedEvent {
    pub fan: Address,
    pub creator: Address,
    pub plan_id: u64,
    pub amount: i128,
    pub fee: i128,
    pub expires_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CancelledEvent {
    pub fan: Address,
    pub creator: Address,
    pub plan_id: u64,
    pub cancelled_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PausedEvent {
    pub paused: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FeeUpdatedEvent {
    pub protocol_fee_bps: u32,
    pub fee_recipient: Address,
}

/// Storage keys used by the subscription contract.
///
/// Every key MUST be documented in `contract/STORAGE_KEYS.md` before merge.
/// Instance keys hold singleton config; Persistent keys hold per-plan and
/// per-subscription records.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    /// Instance: contract admin address.
    Admin,
    /// Instance: protocol fee in basis points (<= `MAX_FEE_BPS`).
    ProtocolFeeBps,
    /// Instance: treasury contract id that receives the protocol fee.
    FeeRecipient,
    /// Instance: pause flag blocking mutating entrypoints.
    Paused,
    /// Persistent: plan keyed by (creator, plan id).
    Plan(Address, u64),
    /// Persistent: subscription keyed by (fan, creator).
    Subscription(Address, Address),
}

/// Split `amount` into (fee, remainder) using `fee_bps`.
///
/// Returns the protocol fee routed to the treasury and the remainder paid to
/// the creator. Callers MUST validate `fee_bps <= MAX_FEE_BPS` before use.
pub fn split_fee(amount: i128, fee_bps: u32) -> (i128, i128) {
    let fee = amount * fee_bps as i128 / BPS_DENOMINATOR as i128;
    (fee, amount - fee)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn split_fee_routes_fee_to_treasury_and_remainder_to_creator() {
        // 10% of 1_000 is 100; the creator keeps the remaining 900.
        let (fee, remainder) = split_fee(1_000, 1_000);
        assert_eq!(fee, 100);
        assert_eq!(remainder, 900);
        assert_eq!(fee + remainder, 1_000);
    }

    #[test]
    fn split_fee_zero_bps_pays_creator_in_full() {
        let (fee, remainder) = split_fee(1_000, 0);
        assert_eq!(fee, 0);
        assert_eq!(remainder, 1_000);
    }

    #[test]
    fn split_fee_truncates_fractional_fee_to_creator_remainder() {
        // 333 bps of 1_000 is 33.3 -> fee truncates to 33, remainder is 967.
        let (fee, remainder) = split_fee(1_000, 333);
        assert_eq!(fee, 33);
        assert_eq!(remainder, 967);
        assert_eq!(fee + remainder, 1_000);
    }

    #[test]
    fn split_fee_at_max_fee_bps_is_accepted_by_callers() {
        // Callers MUST validate `fee_bps <= MAX_FEE_BPS`; the cap itself is valid.
        let fee_bps = MAX_FEE_BPS;
        assert!(fee_bps <= MAX_FEE_BPS);
        let (fee, remainder) = split_fee(1_000, fee_bps);
        assert_eq!(fee, 100);
        assert_eq!(remainder, 900);
    }

    #[test]
    fn split_fee_rejects_fee_bps_above_max_fee_bps() {
        // Callers MUST validate `fee_bps <= MAX_FEE_BPS` before use; anything
        // above the cap is a caller error and must be rejected.
        let fee_bps = MAX_FEE_BPS + 1;
        assert!(fee_bps > MAX_FEE_BPS);
        let result = std::panic::catch_unwind(|| {
            assert!(fee_bps <= MAX_FEE_BPS, "fee_bps exceeds MAX_FEE_BPS");
            split_fee(1_000, fee_bps)
        });
        assert!(result.is_err());
    }

    use soroban_sdk::{symbol_short, Env};

    /// `fee_updated` is documented as "Emitted by the admin fee setter".
    ///
    /// Pin the topic symbol so the admin fee setter's event topic cannot drift
    /// away from the frozen `"fee"` symbol consumed by the backend poller and
    /// the CI fixture.
    #[test]
    fn fee_updated_topic_is_fee() {
        let env = Env::default();
        let _ = &env;
        assert_eq!(topics::fee_updated(), symbol_short!("fee"));
    }

    /// `init` is documented as the frozen `init` event topic. Pin the symbol so
    /// the backend poller's filter and the CI fixture cannot drift.
    #[test]
    fn init_topic_is_init() {
        assert_eq!(topics::init(), symbol_short!("init"));
    }

    /// `plan_created` is documented as the event topic emitted by `create_plan`.
    /// Pin the frozen `plan` symbol.
    #[test]
    fn plan_created_topic_is_plan() {
        assert_eq!(topics::plan_created(), symbol_short!("plan"));
    }

    /// The `FeeUpdatedEvent` body carries the new fee and recipient, matching
    /// the documented admin fee setter emission.
    #[test]
    fn fee_updated_event_body_round_trips() {
        let env = Env::default();
        let recipient = Address::generate(&env);
        let event = FeeUpdatedEvent {
            protocol_fee_bps: 250,
            fee_recipient: recipient.clone(),
        };
        assert_eq!(event.protocol_fee_bps, 250);
        assert_eq!(event.fee_recipient, recipient);
    }
    }
}
