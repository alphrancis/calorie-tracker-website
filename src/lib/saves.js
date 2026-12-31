/** Firestore owns pending writes, including reconnects. Only replay rejected
 * operations. A replacement edit supersedes an older retry for the same key. */
export function createSaves() {
  const listeners = new Set();
  const jobs = new Set();
  let snapshot = { pending: false, failed: [] };
  function publish() {
    const failed = [...jobs].filter(job => job.failed);
    snapshot = { pending: jobs.size > failed.length, failed };
    listeners.forEach(fn => fn());
  }
  async function run(job) {
    job.failed = false;
    publish();
    try {
      await job.write(job.draft);
      jobs.delete(job);
      publish();
      job.finish?.(!job.replaced);
      return !job.replaced;
    } catch (error) {
      console.error(error);
      if (job.replaced) jobs.delete(job);
      else job.failed = true;
      publish();
      return false;
    }
  }
  function supersede(key, draft) {
    if (key) for (const old of jobs) {
      if (old.key !== key || old.replaced) continue;
      // Firestore merges a day by entry ID and a profile by field. Replaying
      // the whole old patch could restore a deleted food or an old username.
      if (draft && old.draft) {
        const remaining = Object.entries(old.draft).filter(([id]) => !Object.hasOwn(draft, id));
        if (remaining.length) {
          old.draft = Object.fromEntries(remaining);
          continue;
        }
      }
      old.replaced = true;
      old.finish?.(false);
      if (old.failed) jobs.delete(old);
    }
  }
  function save(write, label, key, draft, finish) {
    supersede(key, draft);
    const job = { write, label, key, draft, finish, plan: key === 'profile' && !!draft?.sex };
    job.retry = () => jobs.has(job) && job.failed && run(job);
    job.dismiss = () => {
      if (!job.failed || !jobs.delete(job)) return;
      finish?.(false);
      publish();
    };
    jobs.add(job);
    return run(job);
  }
  // Forms need each attempt's result. Background actions (Undo, cleanup,
  // success messages) need the final result even if a retry was required.
  function confirmed(write, label, key, draft) {
    return new Promise(resolve => save(write, label, key, draft, resolve));
  }
  return {
    save, confirmed,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    read: () => snapshot,
  };
}

export function saveStatus({ pending, failed }, online) {
  if (failed.length) return 'Save failed';
  if (!online) return pending ? 'Offline - waiting to sync' : 'Offline';
  return pending ? 'Saving...' : 'Synced';
}
