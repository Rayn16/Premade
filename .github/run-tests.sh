#!/bin/bash
# Runs each test file given, also after one fails, then lists PASS or FAIL for every file. Red if any failed.
# A failed file is also an annotation on the job's check run, so its name can be read without the log.
bad=0; list=''
for f in "$@"; do
  echo "::group::$f"; t=$SECONDS
  if (cd "$(dirname "$f")" && timeout -k 10 900 node "$(basename "$f")"); then r=PASS; else r="FAIL ($?)"; bad=1; fi
  echo '::endgroup::'
  line="$r $f $((SECONDS - t)) s"; list+="$line"$'\n'; echo "$line"
  [ "$r" = PASS ] || echo "::error title=$f::$f failed"
done
echo; echo "$list" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
exit $bad
