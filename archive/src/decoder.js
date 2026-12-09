// Where the model's decoder is (scripts/sync-house.mjs puts it there): on this site, not
// a CDN. Imported before anything that loads the model.
import { useGLTF } from '@react-three/drei'

useGLTF.setDecoderPath('/draco/')
