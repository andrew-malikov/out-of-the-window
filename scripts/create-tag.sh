#!/usr/bin/env bash

set -euo pipefail

if [[ "$(jj log --no-graph -r @ -T empty)" != true ]]; then
    echo "Commit your changes before tagging a release." >&2
    exit 1
fi

revision="$(jj log --no-graph -r @- -T commit_id)"
timestamp="$(jj log --no-graph -r "$revision" -T 'committer.timestamp().format("%s")')"
tag="$(bun scripts/version.js "$timestamp")"

jj tag set "$tag" -r "$revision"
printf 'To publish, run: jj git push --tag %s\n' "$tag"
