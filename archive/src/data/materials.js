// The materials from Supabase (supabase/materials.sql): the same table the game
// uses. house/data/catalogue.js falls back to the ones in the code when this fails.

import { supabase } from './supabase'

export async function fetchMaterials(signal) {
  if (!supabase) throw new Error('no Supabase keys')
  const { data, error } = await supabase.from('materials').select().order('id').abortSignal(signal)
  if (error) throw error
  return data
}
