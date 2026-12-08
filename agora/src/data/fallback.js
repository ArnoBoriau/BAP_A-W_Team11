// The fallback: the materials as they were last copied into the code, one JSON
// file per category. The game uses these when Supabase can't be reached.
// Don't edit them by hand: edit Supabase, then `npm run materials:pull`.

import stone from './fallback/stone.json'
import wood from './fallback/wood.json'
import concrete from './fallback/concrete.json'
import glass from './fallback/glass.json'
import ceramics from './fallback/ceramics.json'
import metals from './fallback/metals.json'
import plastics from './fallback/plastics.json'
import bioplastics from './fallback/bioplastics.json'
import natural from './fallback/natural.json'

export const FALLBACK = [...stone, ...wood, ...concrete, ...glass, ...ceramics, ...metals, ...plastics, ...bioplastics, ...natural]
