(function (root) {
  class SnapshotBuffer {
    constructor({ maxSamples = 16, maxExtrapolationMs = 50 } = {}) {
      this.maxSamples = maxSamples;
      this.maxExtrapolationMs = maxExtrapolationMs;
      this.samples = [];
    }

    push(snapshot, receivedAt) {
      const previous = this.samples[this.samples.length - 1];
      const reset = Boolean(previous && (
        previous.snapshot.round !== snapshot.round
        || snapshot.tick < previous.snapshot.tick
        || (previous.snapshot.phase === "matchEnd" && snapshot.phase === "countdown")
      ));
      if (reset) this.samples.length = 0;

      this.samples.push({ receivedAt, snapshot });
      if (this.samples.length > this.maxSamples) this.samples.shift();
      return reset;
    }

    latestSnapshot() {
      const latest = this.samples[this.samples.length - 1];
      return latest ? latest.snapshot : null;
    }

    interpolate(targetTime) {
      if (this.samples.length === 0) return null;
      const first = this.samples[0];
      if (this.samples.length === 1 || targetTime <= first.receivedAt) return first.snapshot;

      for (let index = 1; index < this.samples.length; index += 1) {
        const after = this.samples[index];
        if (after.receivedAt < targetTime) continue;

        const before = this.samples[index - 1];
        const span = after.receivedAt - before.receivedAt;
        const amount = span > 0 ? (targetTime - before.receivedAt) / span : 1;
        const source = targetTime >= after.receivedAt ? after.snapshot : before.snapshot;
        return this.interpolatePositions(source, before, after, amount);
      }

      const latest = this.samples[this.samples.length - 1];
      if (this.samples.length < 2) return latest.snapshot;
      const before = this.samples[this.samples.length - 2];
      const span = latest.receivedAt - before.receivedAt;
      if (span <= 0) return latest.snapshot;

      const elapsed = Math.min(
        this.maxExtrapolationMs,
        Math.max(0, targetTime - latest.receivedAt)
      );
      if (elapsed === 0) return latest.snapshot;
      return this.interpolatePositions(
        latest.snapshot,
        before,
        latest,
        1 + elapsed / span
      );
    }

    interpolatePositions(source, before, after, amount) {
      return {
        ...source,
        fighters: source.fighters.map((fighter, index) => {
          if (!fighter) return null;
          const from = before.snapshot.fighters[index];
          const to = after.snapshot.fighters[index];
          if (!from || !to || from.slot !== to.slot) {
            return fighter;
          }
          return {
            ...fighter,
            x: from.x + (to.x - from.x) * amount,
            y: from.y + (to.y - from.y) * amount
          };
        })
      };
    }
  }

  const api = { SnapshotBuffer };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ShadowBoundSnapshotBuffer = api;
})(typeof window !== "undefined" ? window : globalThis);
