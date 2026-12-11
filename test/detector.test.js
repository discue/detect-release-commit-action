const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
    DEFAULT_PATTERN,
    detectReleaseCommit,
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

describe("detectReleaseCommit", () => {
    it("detects a direct release commit in head_commit", () => {
        const res = detectReleaseCommit({
            eventPayload: {
                head_commit: { message: "chore(main): release seatling 0.14.1" },
                commits: [{ message: "chore(main): release seatling 0.14.1" }],
            },
        });

        assert.deepEqual(res, {
            isReleaseCommit: true,
            subject: "chore(main): release seatling 0.14.1",
            matchedSubject: "chore(main): release seatling 0.14.1",
            source: "event_payload",
        });
    });

    it("detects a release commit inside eventPayload.commits for a PR merge commit", () => {
        const res = detectReleaseCommit({
            eventPayload: {
                head_commit: {
                    message: "Merge pull request #184 from seatling/release-please--branches--main--components--seatling\n\nchore(main): release seatling 0.14.1",
                },
                commits: [
                    { message: "chore(main): release seatling 0.14.1" },
                    { message: "Merge pull request #184 from seatling/release-please--branches--main--components--seatling\n\nchore(main): release seatling 0.14.1" },
                ],
            },
        });

        assert.deepEqual(res, {
            isReleaseCommit: true,
            subject: "Merge pull request #184 from seatling/release-please--branches--main--components--seatling",
            matchedSubject: "chore(main): release seatling 0.14.1",
            source: "event_payload",
        });
    });

    it("detects a release commit in a multi-commit release PR merge", () => {
        const res = detectReleaseCommit({
            eventPayload: {
                head_commit: {
                    message: "Merge pull request #34 from seatling/release-please--branches--main--components--seatling-sdks",
                },
                commits: [
                    { message: "chore: release 2.0.0" },
                    { message: "chore(license): automate BSL Change Date (+4 years) [skip ci]" },
                    { message: "Merge pull request #34 from seatling/release-please--branches--main--components--seatling-sdks" },
                ],
            },
        });

        assert.deepEqual(res, {
            isReleaseCommit: true,
            subject: "Merge pull request #34 from seatling/release-please--branches--main--components--seatling-sdks",
            matchedSubject: "chore: release 2.0.0",
            source: "event_payload",
        });
    });

    it("falls back to merge commit body when eventPayload.commits is absent", () => {
        const res = detectReleaseCommit({
            eventPayload: {
                head_commit: {
                    message: "Merge pull request #184 from seatling/release-please--branches--main--components--seatling\n\nchore(main): release seatling 0.14.1",
                },
            },
        });

        assert.equal(res.isReleaseCommit, true);
        assert.equal(res.matchedSubject, "chore(main): release seatling 0.14.1");
    });

    it("returns false for a non-release PR merge commit", () => {
        const res = detectReleaseCommit({
            eventPayload: {
                head_commit: {
                    message: "Merge pull request #185 from seatling/feat-ui\n\nfeat: improve layout",
                },
                commits: [
                    { message: "feat: improve layout" },
                    { message: "fix: typo" },
                    { message: "Merge pull request #185 from seatling/feat-ui\n\nfeat: improve layout" },
                ],
            },
        });

        assert.deepEqual(res, {
            isReleaseCommit: false,
            subject: "Merge pull request #185 from seatling/feat-ui",
            matchedSubject: "",
            source: "event_payload",
        });
    });

    it("supports git fallback for merge commits", () => {
        const res = detectReleaseCommit({
            eventPayload: null,
            getGitCommitMessage: () => "Merge pull request #184 from org/release\n\nchore(main): release 1.0.0",
        });

        assert.deepEqual(res, {
            isReleaseCommit: true,
            subject: "Merge pull request #184 from org/release",
            matchedSubject: "chore(main): release 1.0.0",
            source: "git",
        });
    });

    it("evaluates only the subject when explicit inputMessage is provided", () => {
        const res = detectReleaseCommit({
            inputMessage: "Merge pull request #184 from org/release\n\nchore(main): release 1.0.0",
        });

        assert.equal(res.isReleaseCommit, false);
        assert.equal(res.source, "input");
    });
});
