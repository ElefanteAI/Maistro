import Foundation

public let maestroMobileModel = "google/gemma-3n-E2B-it-litert-lm"
public let maestroMobilePort: UInt16 = 11_435

public struct ChatMessage: Equatable, Sendable {
    public let role: String
    public let content: String
}

public struct ChatCompletionRequest: Equatable, Sendable {
    public let model: String
    public let messages: [ChatMessage]
    public let temperature: Double
    public let topP: Double
    public let maxTokens: Int
}

public enum OpenAIContractError: String, Error, LocalizedError {
    case requestTooLarge = "request_too_large"
    case invalidJSON = "invalid_json"
    case streamingNotSupported = "streaming_not_supported"
    case unsupportedModel = "unsupported_model"
    case messagesRequired = "messages_required"
    case invalidMessageCount = "invalid_message_count"
    case unsupportedMessageRole = "unsupported_message_role"
    case emptyMessage = "empty_message"
    case lastMessageMustBeUser = "last_message_must_be_user"

    public var errorDescription: String? { rawValue }
}

public enum OpenAIContract {
    private static let maximumRequestBytes = 1_000_000

    public static func parse(_ data: Data) throws -> ChatCompletionRequest {
        guard data.count <= maximumRequestBytes else { throw OpenAIContractError.requestTooLarge }
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw OpenAIContractError.invalidJSON
        }
        if json["stream"] as? Bool == true { throw OpenAIContractError.streamingNotSupported }
        guard json["model"] as? String == maestroMobileModel else { throw OpenAIContractError.unsupportedModel }
        guard let rawMessages = json["messages"] as? [[String: Any]] else {
            throw OpenAIContractError.messagesRequired
        }
        guard (1...64).contains(rawMessages.count) else { throw OpenAIContractError.invalidMessageCount }
        let messages = try rawMessages.map { raw -> ChatMessage in
            guard let role = raw["role"] as? String, ["system", "user", "assistant"].contains(role) else {
                throw OpenAIContractError.unsupportedMessageRole
            }
            guard let content = (raw["content"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !content.isEmpty else {
                throw OpenAIContractError.emptyMessage
            }
            return ChatMessage(role: role, content: content)
        }
        guard messages.last?.role == "user" else { throw OpenAIContractError.lastMessageMustBeUser }
        return ChatCompletionRequest(
            model: maestroMobileModel,
            messages: messages,
            temperature: min(max(number(json["temperature"]) ?? 0.4, 0), 2),
            topP: min(max(number(json["top_p"]) ?? 0.95, 0), 1),
            maxTokens: min(max(integer(json["max_tokens"]) ?? 500, 1), 900)
        )
    }

    public static func completion(id: String, content: String, backend: String) throws -> Data {
        try JSONSerialization.data(withJSONObject: [
            "id": id,
            "object": "chat.completion",
            "created": Int(Date().timeIntervalSince1970),
            "model": maestroMobileModel,
            "system_fingerprint": "litert-lm-0.14.0-\(backend)",
            "choices": [[
                "index": 0,
                "message": ["role": "assistant", "content": content],
                "finish_reason": "stop",
            ]],
        ])
    }

    public static func error(code: String, message: String) -> Data {
        (try? JSONSerialization.data(withJSONObject: [
            "error": ["code": code, "message": message, "type": "invalid_request_error"],
        ])) ?? Data("{\"error\":{\"code\":\"serialization_error\"}}".utf8)
    }

    private static func number(_ value: Any?) -> Double? {
        (value as? NSNumber)?.doubleValue
    }

    private static func integer(_ value: Any?) -> Int? {
        (value as? NSNumber)?.intValue
    }
}
