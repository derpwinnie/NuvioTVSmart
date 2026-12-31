#!/usr/bin/env bash
# Merges an upstream release tag into the working tree, without a commit or a push.
# The fork keeps its own README, AGENTS.md and .github; any other conflict is an error.
set -euo pipefail
cd "$(dirname "$0")/.."

tag="${1:?usage: merge-upstream.sh <tag>}"
if [[ ! "$tag" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "Not a release tag: $tag" >&2
  exit 1
fi
upstream="${NUVIO_UPSTREAM_URL:-https://github.com/NuvioMedia/NuvioTVSmart.git}"

git fetch --no-tags "$upstream" "+refs/tags/$tag:refs/upstream/$tag"
commit="$(git rev-parse "refs/upstream/$tag^{commit}")"
if git merge-base --is-ancestor "$commit" HEAD; then
  echo "Upstream $tag is already in this branch."
  exit 0
fi

git merge --no-commit --no-ff "$commit" || true
git rev-parse --verify --quiet MERGE_HEAD >/dev/null || { echo "Merge did not start" >&2; exit 1; }
git rm -r --quiet --cached --ignore-unmatch .github
rm -rf .github
git checkout HEAD -- .github README.md AGENTS.md

conflicts="$(git diff --name-only --diff-filter=U)"
if [[ -n "$conflicts" ]]; then
  printf 'Upstream %s conflicts with files of the fork:\n%s\n' "$tag" "$conflicts" >&2
  exit 1
fi
echo "Merged upstream $tag."
