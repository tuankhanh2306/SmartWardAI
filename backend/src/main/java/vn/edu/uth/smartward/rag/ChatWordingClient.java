package vn.edu.uth.smartward.rag;

/**
 * Dedicated optional wording client for {@link ChatAnswerLayer}, intentionally decoupled
 * from {@link vn.edu.uth.smartward.ai.AiModelClient} so embedding/planner primary bean routing
 * (e.g., SidecarAiModelClient) never shadows conversational wording generation.
 */
public interface ChatWordingClient {

    /**
     * @return true only when a live wording provider is configured with a non-placeholder key.
     */
    boolean isAvailable();

    /**
     * Generates a JSON-formatted wording response for the given system and redacted user prompts.
     */
    String generateWording(String systemPrompt, String userPrompt);
}
