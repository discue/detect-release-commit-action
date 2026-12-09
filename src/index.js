const fs = require("node:fs");
const core = require("@actions/core");

const { isReleaseCommit, resolveCommitMessage } = require("./detector");

/**
 * Load the GitHub Actions event payload from GITHUB_EVENT_PATH if available.
 * @returns {object|null}
 */
function loadEventPayload() {
    const eventPath = process.env.GITHUB_EVENT_PATH;
    if (!eventPath || !fs.existsSync(eventPath)) {
        return null;
    }

    const raw = fs.readFileSync(eventPath, "utf8");

    return JSON.parse(raw);
}

/**
 * Action entrypoint.
 */
function run() {
    try {
        const pattern = core.getInput("pattern");
        const inputMessage = core.getInput("commit-message");
        const eventPayload = loadEventPayload();

        const { message, source } = resolveCommitMessage({
            inputMessage,
            eventPayload,
        });

        const result = isReleaseCommit(message, pattern);
        const flag = String(result.isReleaseCommit);

        core.info(`Commit source: ${source}`);
        core.info(`Commit subject: "${result.subject}"`);
        core.info(`Release commit detected: ${flag}`);

        core.setOutput("is-release-commit", flag);
        core.setOutput("skip", flag);
    } catch (error) {
        core.setFailed(error.message);
    }
}

run();
