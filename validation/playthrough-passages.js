// Every passage the playthrough takes: where its threshold is and which way it leads.
import * as passage from '/src/config/passage.ts';
import { SINKHOLE, SINKHOLE_FRAME, WRECK_FRAME } from '/src/config/wreck.ts';
const along = ({ origin, forward }, way = 1) => ({
  at: { ...origin },
  dir: { x: forward.x * way, y: 0, z: forward.z * way },
});
export const ALL_FRAMES = {
  'aquarium>outer': along(passage.CREVICE_FRAME),
  'outer>kelp': along(passage.CLEFT_FRAME),
  'kelp>wreck': {
    at: { x: SINKHOLE.x, y: SINKHOLE.threshold, z: SINKHOLE.z },
    dir: { x: 0, y: -1, z: 0 },
  },
  'wreck>cave': along(passage.WRECK_LINK_FRAME),
  'cave>ice': along(passage.ICE_GATE_FRAME),
  'ice>outer': along(passage.SECRET_ICE_FRAME),
  'outer>aquarium': along(passage.TUNNEL_FRAME, -1),
};
/** Every threshold a water has, so that looking round it does not wander out of it. */
export const WAYS_OUT = {
  aquarium: [passage.CREVICE_FRAME],
  outer: [
    passage.TUNNEL_FRAME,
    passage.CLEFT_FRAME,
    passage.SECRET_OUTER_FRAME,
  ],
  kelp: [passage.KELP_FRAME, passage.GROTTO_FRAME, SINKHOLE_FRAME],
  wreck: [WRECK_FRAME, passage.WRECK_LINK_FRAME],
  cave: [passage.CAVE_FRAME, passage.CAVE_LINK_FRAME, passage.ICE_GATE_FRAME],
  ice: [passage.ICE_FRAME, passage.SECRET_ICE_FRAME],
};
