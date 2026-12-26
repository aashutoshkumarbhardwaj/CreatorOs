// The former generic worker simulated email and AI job completion, which could
// report success without performing either operation. Real background work is
// served by dedicated, implemented workers (`worker:dm` and
// `worker:assistant`). Keep this entrypoint as a loud migration guard for old
// deployment commands instead of silently acknowledging queued jobs.
if (require.main === module) {
  console.error(JSON.stringify({
    event: 'legacy_worker_disabled',
    code: 'NO_IMPLEMENTED_HANDLERS',
    message: 'Use the dedicated DM or assistant worker; generic email/AI handlers are not implemented.',
  }));
  process.exitCode = 1;
}

module.exports = { disabled: true };
