import Foundation

public struct HttpRequest: Equatable {
    public let method: String
    public let path: String
    public let headers: [String: String]
    public let body: Data
}

public enum HttpRequestError: Error {
    case headerTooLarge
    case invalidRequestLine
    case invalidHeader
    case tooManyHeaders
    case invalidContentLength
    case transferEncodingNotSupported
    case contentTypeMustBeJSON
}

public enum HttpRequestParser {
    static let maximumHeaderBytes = 64 * 8_192
    static let maximumBodyBytes = 1_000_000

    public static func parseIfComplete(_ data: Data) throws -> HttpRequest? {
        let separator = Data("\r\n\r\n".utf8)
        guard let headerRange = data.range(of: separator) else {
            if data.count > maximumHeaderBytes { throw HttpRequestError.headerTooLarge }
            return nil
        }
        guard headerRange.lowerBound <= maximumHeaderBytes else { throw HttpRequestError.headerTooLarge }
        guard let headerText = String(data: data[..<headerRange.lowerBound], encoding: .utf8) else {
            throw HttpRequestError.invalidRequestLine
        }
        let lines = headerText.components(separatedBy: "\r\n")
        let requestParts = lines.first?.split(separator: " ").map(String.init) ?? []
        guard requestParts.count == 3 else { throw HttpRequestError.invalidRequestLine }
        guard lines.count <= 65 else { throw HttpRequestError.tooManyHeaders }
        var headers: [String: String] = [:]
        for line in lines.dropFirst() {
            guard let delimiter = line.firstIndex(of: ":") else { throw HttpRequestError.invalidHeader }
            let name = line[..<delimiter].lowercased()
            let value = line[line.index(after: delimiter)...].trimmingCharacters(in: .whitespaces)
            headers[name] = value
        }
        if headers["transfer-encoding"] != nil { throw HttpRequestError.transferEncodingNotSupported }
        let contentLength = Int(headers["content-length"] ?? "0") ?? -1
        guard (0...maximumBodyBytes).contains(contentLength) else { throw HttpRequestError.invalidContentLength }
        if requestParts[0] == "POST" {
            let contentType = headers["content-type"]?.split(separator: ";").first?.trimmingCharacters(in: .whitespaces)
            guard contentType == "application/json" else { throw HttpRequestError.contentTypeMustBeJSON }
        }
        let bodyStart = headerRange.upperBound
        guard data.count >= bodyStart + contentLength else { return nil }
        return HttpRequest(
            method: requestParts[0],
            path: requestParts[1].split(separator: "?").first.map(String.init) ?? requestParts[1],
            headers: headers,
            body: data.subdata(in: bodyStart..<(bodyStart + contentLength))
        )
    }
}
