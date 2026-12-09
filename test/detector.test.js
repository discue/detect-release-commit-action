const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
    DEFAULT_PATTERN,
    extractSubject,
    isReleaseCommit,
    resolveCommitMessage,
} = require("../src/detector");

describe("extractSubject", () => {
    it("returns the trimmed first line of a multi-line commit message", () => {
        const msg = "  chore(main): release 1.2.3  \n\n* feat: something\n";
        assert.equal(extractSubject(msg), "chore(main): release 1.2.3");
    });

    it("returns empty string for non-string or blank input", () => {
        assert.equal(extractSubject(""), "");
        assert.equal(extractSubject("   \n  "), "");
        assert.equal(extractSubject(null), "");
    });
});

describe("isReleaseCommit", () => {
    const releaseSubjects = [
        "chore: release 1.0.0",
        "chore(main): release 1.2.3",
        "chore(master): release 0.1.0-alpha.1",
        "chore(main): release my-package 2.0.0",
        "chore(release-v2): release 2.1.0\n\n## [2.1.0](https://example.com)\n### Features\n* add x",
    ];

    for (const msg of releaseSubjects) {
        it(`detects release commit: ${msg.split("\n")[0]}`, () => {
            const res = isReleaseCommit(msg, DEFAULT_PATTERN);
            assert.equal(res.isReleaseCommit, true);
        });
    }

    const nonReleaseSubjects = [
        "feat: add release button",
        "fix(release): handle null value",
        "chore: update dependencies",
        "chore(deps): bump eslint from 7.0.0 to 7.32.0",
        "chore: release-notes update",
        "Revert \"chore(main): release 1.2.3\"",
    ];

    for (const msg of nonReleaseSubjects) {
        it(`ignores non-release commit: ${msg}`, () => {
            const res = isReleaseCommit(msg, DEFAULT_PATTERN);
            assert.equal(res.isReleaseCommit, false);
        });
    }

    it("supports custom regex patterns", () => {
        const res = isReleaseCommit("release: v1.0.0", "^release: v\\d+");
        assert.equal(res.isReleaseCommit, true);
    });

    it("throws a clear error on invalid regex pattern", () => {
        assert.throws(
            () => isReleaseCommit("chore: release 1.0.0", "[invalid"),
            /Invalid release commit regex pattern/
        );
    });
});

describe("resolveCommitMessage", () => {
    it("prefers explicit inputMessage over eventPayload and git", () => {
        const res = resolveCommitMessage({
            inputMessage: "chore: release 1.0.0",
            eventPayload: { head_commit: { message: "feat: other" } },
            getGitCommitMessage: () => "fix: git",
        });

        assert.deepEqual(res, {
            message: "chore: release 1.0.0",
            source: "input",
        });
    });

    it("uses eventPayload.head_commit.message when inputMessage is empty", () => {
        const res = resolveCommitMessage({
            inputMessage: "",
            eventPayload: { head_commit: { message: "chore(main): release 2.0.0" } },
            getGitCommitMessage: () => "fix: git",
        });

        assert.deepEqual(res, {
            message: "chore(main): release 2.0.0",
            source: "event_payload",
        });
    });

    it("falls back to git when eventPayload lacks head_commit", () => {
        const res = resolveCommitMessage({
            inputMessage: "",
            eventPayload: { pull_request: { number: 42 } },
            getGitCommitMessage: () => "feat: from git",
        });

        assert.deepEqual(res, {
            message: "feat: from git",
            source: "git",
        });
    });

    it("throws a helpful error when git fails and no payload/input exists", () => {
        assert.throws(
            () => resolveCommitMessage({
                inputMessage: "",
                eventPayload: null,
                getGitCommitMessage: () => {
                    throw new Error("not a git repository");
                },
            }),
            /Unable to resolve commit message/
        );
    });
});
