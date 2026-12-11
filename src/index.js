const fs = require("node:fs");
const core = require("@actions/core");

const { detectReleaseCommit } = require("./detector");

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

        const result = detectReleaseCommit({
            inputMessage,
            eventPayload,
            pattern,
        });

        const flag = String(result.isReleaseCommit);

        core.info(`Commit source: ${result.source}`);
        core.info(`Commit subject: "${result.subject}"`);
        if (result.isReleaseCommit && result.matchedSubject && result.matchedSubject !== result.subject) {
            core.info(`Matched release commit subject: "${result.matchedSubject}"`);
        }
        core.info(`Release commit detected: ${flag}`);

        core.setOutput("release-detected", flag);
        core.setOutput("skip", flag);
    } catch (error) {
        core.setFailed(error.message);
    }
}

run();
