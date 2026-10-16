/**
 * The name `handle_new_user` gives an account before its owner has typed one.
 *
 * Mirrors migration 0041. It used to be the email local part, or for a phone
 * signup the phone number — and `full_name` is what the counterparty functions
 * return to the *other* party, so that default published a contact detail.
 */
export const PLACEHOLDER_NAME = 'New member';

/**
 * The stored name as a form's starting value: empty when it is still the
 * signup placeholder, so nobody submits "New member" as their name by pressing
 * Continue on a pre-filled field.
 */
export function typedNameOrEmpty(name: string | null | undefined): string {
  const trimmed = (name ?? '').trim();
  return trimmed === PLACEHOLDER_NAME ? '' : trimmed;
}
