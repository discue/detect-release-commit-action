const { execFileSync } = require("node:child_process");

const DEFAULT_PATTERN = "^chore(\\([^)]+\\))?: release\\s";

/**
 * Extract the first non-empty subject line from a commit message.
 * @param {string} commitMessage
 * @returns {string}
 */
function extractSubject(commitMessage) {
    if (typeof commitMessage !== "string") {
        return "";
    }

    const lines = commitMessage.trim().split(/\r?\n/);

    return lines[0] ? lines[0].trim() : "";
}

/**
 * Determine whether a commit message corresponds to a release-please release commit.
 * @param {string} commitMessage
 * @param {string} [pattern]
 * @returns {{ isReleaseCommit: boolean, subject: string }}
 */
function isReleaseCommit(commitMessage, pattern = DEFAULT_PATTERN) {
    const activePattern = pattern || DEFAULT_PATTERN;
    let regex;

    try {
        regex = new RegExp(activePattern);
    } catch (err) {
        throw new Error(`Invalid release commit regex pattern "${activePattern}": ${err.message}`);
    }

    const subject = extractSubject(commitMessage);

    return {
        isReleaseCommit: Boolean(subject && regex.test(subject)),
        subject,
    };
}

/**
 * Read the current HEAD commit message from the local git repository.
 * @returns {string}
 */
function readHeadCommitFromGit() {
    return execFileSync("git", ["log", "-1", "--pretty=%B"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
    }).trim();
}

/**
 * Resolve the commit message from explicit input, GitHub event payload, or local git.
 * @param {object} options
 * @param {string} [options.inputMessage]
 * @param {object|null} [options.eventPayload]
 * @param {() => string} [options.getGitCommitMessage]
 * @returns {{ message: string, source: string }}
 */
function resolveCommitMessage({
    inputMessage = "",
    eventPayload = null,
    getGitCommitMessage = readHeadCommitFromGit,
} = {}) {
    if (inputMessage && inputMessage.trim()) {
        return { message: inputMessage.trim(), source: "input" };
    }

    const headMessage = eventPayload?.head_commit?.message;
    if (typeof headMessage === "string" && headMessage.trim()) {
        return { message: headMessage.trim(), source: "event_payload" };
    }

    try {
        const gitMessage = getGitCommitMessage();
        if (gitMessage && gitMessage.trim()) {
            return { message: gitMessage.trim(), source: "git" };
        }
    } catch (err) {
        throw new Error(
            `Unable to resolve commit message from event payload or local git repository (${err.message}). ` +
            "Ensure actions/checkout ran before this step or provide the commit-message input."
        );
    }

    throw new Error(
        "Unable to resolve commit message: no commit-message input, head_commit in event payload, or git commit found."
    );
}

module.exports = {
    DEFAULT_PATTERN,
    extractSubject,
    isReleaseCommit,
    readHeadCommitFromGit,
    resolveCommitMessage,
};
