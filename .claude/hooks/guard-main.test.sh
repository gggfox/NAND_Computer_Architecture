#!/usr/bin/env bash
set -u
hook="$(dirname "$0")/guard-main.py"
failed=0
run() {
  local expected="$1" command="$2" code
  jq -n --arg cwd "$PWD" --arg command "$command" '{tool_name: "Bash", cwd: $cwd, tool_input: {command: $command}}' | python3 "$hook" >/dev/null 2>&1
  code=$?
  if [ "$code" -ne "$expected" ]; then
    echo "FAIL: expected exit $expected, got $code: $command"
    failed=1
  else
    echo "ok: exit $code: $command"
  fi
}
run 2 "git push origin main"
run 2 "git push origin HEAD:main"
run 2 "git push --force origin production"
run 2 "git push --all"
run 2 "cd /tmp && git push origin main"
run 0 "git push -u origin claude/some-branch"
run 0 "git push --force-with-lease origin claude/some-branch"
run 0 "git push origin feature/main-menu"
run 0 "git status"
exit "$failed"
