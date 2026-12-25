// Every passage the playthrough takes: where its threshold is and which way it leads.
import * as passage from '/src/config/passage.ts';
import { SINKHOLE } from '/src/config/wreck.ts';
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
