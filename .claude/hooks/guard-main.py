#!/usr/bin/env python3
import json
import re
import shlex
import subprocess
import sys

PROTECTED = {"main", "staging", "production"}

MESSAGE = """BLOCKED: {reason}
This repo accepts changes to `main`, `staging` and `production` only through a pull request (see CLAUDE.md).
1. Create a branch: git worktree add .claude/worktrees/<name> -b <branch> origin/main
2. Commit on that branch and push that branch.
3. Open a pull request with `gh pr create`. The owner merges it."""

SEPARATORS = set(";&|()")
GIT_VALUE_OPTIONS = {"-c", "--git-dir", "--work-tree", "--namespace", "--config-env"}
PUSH_VALUE_OPTIONS = {"-o", "--push-option", "--repo", "--receive-pack", "--exec"}


def current_branch(directory):
    try:
        done = subprocess.run(
            ["git", "-C", directory, "symbolic-ref", "--short", "-q", "HEAD"],
            capture_output=True,
            text=True,
            timeout=5,
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return done.stdout.strip()


def segments(command):
    text = command.replace("\\\n", " ").replace("\n", " ; ")
    lexer = shlex.shlex(text, posix=True, punctuation_chars=True)
    lexer.whitespace_split = True
    current = []
    for word in lexer:
        if word and set(word) <= SEPARATORS:
            if current:
                yield current
            current = []
        else:
            current.append(word)
    if current:
        yield current


def push_reason(args, branch):
    positional, skip = [], False
    for arg in args:
        if skip:
            skip = False
        elif arg in ("--all", "--mirror", "--branches"):
            return "`git push {}` pushes all branches, which includes `main`.".format(arg)
        elif arg in PUSH_VALUE_OPTIONS:
            skip = True
        elif not arg.startswith("-"):
            positional.append(arg)
    refspecs = positional[1:]
    if not refspecs:
        if branch in PROTECTED:
            return "`git push` with no branch name pushes the current branch, `{}`.".format(branch)
        return None
    for refspec in refspecs:
        target = refspec.lstrip("+").split(":")[-1]
        if target.startswith("refs/heads/"):
            target = target[len("refs/heads/"):]
        if target in ("HEAD", "@"):
            target = branch
        if target in PROTECTED:
            return "`git push` of `{}` writes to `{}`.".format(refspec, target)
    return None


def find_reason(command, directory):
    for words in segments(command):
        while words and re.match(r"^\w+=", words[0]):
            words = words[1:]
        if len(words) < 2 or words[0].rsplit("/", 1)[-1] != "git":
            continue
        git_dir, i = directory, 1
        while i < len(words) and words[i].startswith("-"):
            if words[i] == "-C" and i + 1 < len(words):
                git_dir = words[i + 1]
                i += 2
            elif words[i] in GIT_VALUE_OPTIONS:
                i += 2
            else:
                i += 1
        if i < len(words) and words[i] == "push":
            reason = push_reason(words[i + 1:], current_branch(git_dir))
            if reason:
                return reason
    return None


def main():
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return 0
    command = (event.get("tool_input") or {}).get("command") or ""
    if "git" not in command:
        return 0
    directory = event.get("cwd") or "."
    try:
        reason = find_reason(command, directory)
    except ValueError:
        reason = None
        if re.search(r"\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\b(main|staging|production)\b", command):
            reason = "this command can push to a protected branch, and the hook could not read it fully."
    if reason:
        sys.stderr.write(MESSAGE.format(reason=reason) + "\n")
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
