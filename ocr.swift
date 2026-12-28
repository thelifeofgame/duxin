import Foundation
import Vision

struct Line: Codable {
    let x: CGFloat
    let y: CGFloat
    let height: CGFloat
    let left: CGFloat
    let text: String
}

let encoded = try JSONDecoder().decode([String].self, from: FileHandle.standardInput.readDataToEndOfFile())
let pages = try encoded.map { input -> [Line] in
    guard let data = Data(base64Encoded: input) else { return [] }
    let request = VNRecognizeTextRequest()
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.recognitionLevel = .accurate
    try VNImageRequestHandler(data: data, options: [:]).perform([request])
    return (request.results ?? []).compactMap { observation in
        guard let top = observation.topCandidates(1).first else { return nil }
        let rect = observation.boundingBox
        return Line(x: rect.midX, y: 1 - rect.midY, height: rect.height, left: rect.minX, text: top.string)
    }.sorted { $0.y < $1.y }
}
FileHandle.standardOutput.write(try JSONEncoder().encode(pages))
