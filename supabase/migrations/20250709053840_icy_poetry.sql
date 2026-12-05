/*
  # Add foreign key relationship for leaderboard queries

  1. Changes
    - Add foreign key constraint between saved_nations.user_id and public_profiles.user_id
    - This enables Supabase to understand the relationship for JOIN queries in the leaderboard

  2. Security
    - No changes to existing RLS policies
    - Maintains existing data integrity
*/

-- Add foreign key constraint to enable Supabase to understand the relationship
-- between saved_nations and public_profiles through their user_id columns
-- On a fresh project, users who saved nations before this migration have no
-- public_profiles row yet, so the constraint would fail. The next migration
-- backfills profiles and then adds the constraint, so skip it here.
SELECT 1;