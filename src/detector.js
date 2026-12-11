const { execFileSync } = require("node:child_process");

const DEFAULT_PATTERN = "^chore(\\([^)]+\\))?: release\\s";
const MERGE_SUBJECT_PATTERN = /^Merge (pull request #\d+|branch\b)/i;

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
 * Extract all trimmed non-empty lines from a commit message.
 * @param {string} commitMessage
 * @returns {string[]}
 */
function extractMessageLines(commitMessage) {
    if (typeof commitMessage !== "string") {
        return [];
    }

    return commitMessage
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
}

/**
 * Determine whether a commit subject represents a merge commit.
 * @param {string} subject
 * @returns {boolean}
 */
function isMergeCommitSubject(subject) {
    return typeof subject === "string" && MERGE_SUBJECT_PATTERN.test(subject.trim());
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

/**
 * Detect whether the current commit or merge push represents a release-please release commit.
 * @param {object} [options]
 * @param {string} [options.inputMessage]
 * @param {object|null} [options.eventPayload]
 * @param {string} [options.pattern]
 * @param {() => string} [options.getGitCommitMessage]
 * @returns {{ isReleaseCommit: boolean, subject: string, matchedSubject: string, source: string }}
 */
function detectReleaseCommit({
    inputMessage = "",
    eventPayload = null,
    pattern = DEFAULT_PATTERN,
    getGitCommitMessage = readHeadCommitFromGit,
} = {}) {
    const { message, source } = resolveCommitMessage({
        inputMessage,
        eventPayload,
        getGitCommitMessage,
    });

    const headResult = isReleaseCommit(message, pattern);
    if (headResult.isReleaseCommit) {
        return {
            isReleaseCommit: true,
            subject: headResult.subject,
            matchedSubject: headResult.subject,
            source,
        };
    }

    if (source !== "input" && isMergeCommitSubject(headResult.subject)) {
        if (source === "event_payload" && Array.isArray(eventPayload?.commits)) {
            for (const commit of eventPayload.commits) {
                const commitResult = isReleaseCommit(commit?.message, pattern);
                if (commitResult.isReleaseCommit) {
                    return {
                        isReleaseCommit: true,
                        subject: headResult.subject,
                        matchedSubject: commitResult.subject,
                        source,
                    };
                }
            }
        }

        const bodyLines = extractMessageLines(message).slice(1);
        for (const line of bodyLines) {
            const lineResult = isReleaseCommit(line, pattern);
            if (lineResult.isReleaseCommit) {
                return {
                    isReleaseCommit: true,
                    subject: headResult.subject,
                    matchedSubject: lineResult.subject,
                    source,
                };
            }
        }
    }

    return {
        isReleaseCommit: false,
        subject: headResult.subject,
        matchedSubject: "",
        source,
    };
}

module.exports = {
    DEFAULT_PATTERN,
    MERGE_SUBJECT_PATTERN,
    detectReleaseCommit,
    extractMessageLines,
    extractSubject,
    isMergeCommitSubject,
    isReleaseCommit,
    readHeadCommitFromGit,
    resolveCommitMessage,
};
