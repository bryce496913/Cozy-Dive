import { strokePose, swimStyle } from './SwimStyle';
import { fishFinStroke } from './lowPoly/motion';
import { FishRenderBatch } from './FishRenderBatch';
import type { PlayerPresence } from './FishDiverReaction';
import * as THREE from 'three';
import { angleDifference, type FishEntity } from './FishEntity';
import { FishGeometry, type FishVisual } from './FishGeometry';
import type { FishHabitat } from './FishHabitat';
import { FishSimulation } from './FishMovement';
import { spawnFish } from './FishSpawner';
import { FISH_SPECIES, FISH_TIMING, type FishSpecies } from './FishSpecies';

const interpolate = (a: number, b: number, alpha: number): number =>
  a + (b - a) * alpha;

/** Environment-owned bridge: pure simulation + shared species resources + individual poses. */
export class FishSystem {
  readonly root = new THREE.Group();
  readonly simulation: FishSimulation;
  readonly templates: readonly FishGeometry[];
  readonly visuals: readonly FishVisual[];
  private disposed = false;
  readonly batches: readonly FishRenderBatch[];
  constructor(
    habitat: FishHabitat,
    species: readonly FishSpecies[] = FISH_SPECIES,
    seed: number = FISH_TIMING.seed,
    /**
     * v0.6 Pass 051: an added population that schools with `companions` (the tank's home fish)
     * without moving them; its ids start after theirs.
     */
    companions: readonly FishEntity[] = [],
  ) {
    this.root.name = 'Tropical marine fish';
    const firstId = companions.reduce((m, f) => Math.max(m, f.id + 1), 0);
    this.simulation = new FishSimulation(
      spawnFish(habitat, species, seed, undefined, firstId),
      habitat,
      companions,
    );
    this.templates = species.map((s) => new FishGeometry(s));
    this.visuals = this.simulation.fish.map((fish) => {
      const template = this.templates.find((t) => t.species === fish.species)!;
      const visual = template.create(fish.size);
      if (
        fish.species.marking === 'chromis' ||
        fish.species.marking === 'clownfish'
      )
        visual.root.userData.marineTint = new THREE.Color().setRGB(
          0.87 + (fish.id % 5) * 0.025,
          0.94 + (fish.id % 3) * 0.02,
          0.91 + (fish.id % 4) * 0.025,
        );
      visual.root.name = `${fish.species.name} ${fish.id + 1}`;
      if (!fish.species.detail) this.root.add(visual.root);
      return visual;
    });
    const batches: FishRenderBatch[] = [];
    for (const s of species)
      if (s.detail) {
        const visuals = this.visuals.filter(
          (_, i) => this.simulation.fish[i].species === s,
        );
        if (visuals.length) {
          const batch = new FishRenderBatch(visuals);
          batches.push(batch);
          this.root.add(batch.root);
        }
      }
    this.batches = batches;
    this.update(0, false, false);
  }
  update(
    dt: number,
    active: boolean,
    reducedMotion: boolean,
    player?: PlayerPresence,
  ): void {
    if (this.disposed) return;
    this.simulation.advance(dt, active, player);
    const alpha = this.simulation.alpha;
    for (let i = 0; i < this.simulation.fish.length; i++) {
      const fish = this.simulation.fish[i],
        visual = this.visuals[i];
      visual.root.position.set(
        interpolate(fish.previousPosition.x, fish.position.x, alpha),
        interpolate(fish.previousPosition.y, fish.position.y, alpha),
        interpolate(fish.previousPosition.z, fish.position.z, alpha),
      );
      const yaw =
          fish.previousYaw +
          angleDifference(fish.yaw, fish.previousYaw) * alpha,
        pitch = interpolate(fish.previousPitch, fish.pitch, alpha);
      visual.root.rotation.set(
        reducedMotion ? 0 : interpolate(fish.previousBank, fish.bank, alpha),
        yaw,
        pitch +
          (reducedMotion
            ? 0
            : interpolate(
                fish.behavior.previousGesture,
                fish.behavior.gesture,
                alpha,
              )),
        'YZX',
      );
      const phase =
        fish.previousPhase +
        angleDifference(fish.phase, fish.previousPhase) * alpha;
      const ratio = Math.min(
        1.4,
        Math.hypot(fish.velocity.x, fish.velocity.y, fish.velocity.z) /
          (fish.species.speed * fish.speedFactor),
      );
      // Pass 027: the stroke follows the species' locomotion family, its speed and its effort.
      const pose = strokePose(
        phase,
        ratio,
        fish.thrust,
        angleDifference(fish.yaw, fish.previousYaw),
        swimStyle(fish.species.id),
        reducedMotion,
      );
      visual.rear.rotation.y = pose.rear;
      visual.tail.rotation.y = pose.tail * fish.species.tailAngle;
      const effort = Math.max(-1, Math.min(1, pose.tail));
      if (visual.body.morphTargetInfluences) {
        visual.body.morphTargetInfluences[0] = Math.max(0, effort);
        visual.body.morphTargetInfluences[1] = Math.max(0, -effort);
      }
      const finEffort = pose.pectoral;
      fishFinStroke(visual.body, finEffort);
      visual.root.userData.finEffort = finEffort;
      visual.leftPectoral.rotation.y =
        0.45 + pose.pectoralSpread + finEffort * 0.14;
      visual.rightPectoral.rotation.y =
        -0.45 - pose.pectoralSpread - finEffort * 0.14;
    }
    for (const batch of this.batches) batch.update();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.batches.forEach((b) => b.dispose());
    this.root.removeFromParent();
    this.root.clear();
    for (const template of this.templates) template.dispose();
  }
}
