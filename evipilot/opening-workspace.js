/* Python bindings accumulate. Reassigning a name replaces its value, not its identity. */
(() => {
  function snapshot(steps, index, committed) {
    const bindings = new Map();
    const last = committed ? index : index - 1;
    for (let i = 0; i <= last; i++) {
      for (const name of steps[i].writes || []) {
        const old = bindings.get(name);
        bindings.set(name, {name, created: old ? old.created : i, updated: i});
      }
    }
    const reads = new Set(steps[index].reads || []);
    return [...bindings.values()].map(binding => ({
      ...binding,
      status: committed && binding.updated === index
        ? binding.created === index ? 'new' : 'updated'
        : reads.has(binding.name) ? 'reused' : 'retained'
    }));
  }
  window.EviOpeningWorkspace = {snapshot};
})();
