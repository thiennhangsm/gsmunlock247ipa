import Foundation
import UIKit
import Vision
import ImageIO
import Capacitor

@objc(IUnlockImeiOcrPlugin)
public class IUnlockImeiOcrPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "IUnlockImeiOcrPlugin"
    public let jsName = "IUnlockImeiOcr"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "scanImage", returnType: CAPPluginReturnPromise)
    ]

    @objc func scanImage(_ call: CAPPluginCall) {
        guard let rawInput = call.getString("imageBase64"), !rawInput.isEmpty else {
            call.reject("Missing imageBase64")
            return
        }

        let started = CFAbsoluteTimeGetCurrent()
        DispatchQueue.global(qos: .userInitiated).async {
            var base64String = rawInput.trimmingCharacters(in: .whitespacesAndNewlines)
            if let commaRange = base64String.range(of: ";base64,") {
                base64String = String(base64String[commaRange.upperBound...])
            }

            guard let data = Data(base64Encoded: base64String, options: .ignoreUnknownCharacters),
                  let image = UIImage(data: data),
                  let prepared = self.prepareCgImage(image, maxDimension: 2200) else {
                DispatchQueue.main.async {
                    call.reject("Failed to decode image bytes")
                }
                return
            }

            var best = self.runVisionPass(cgImage: prepared, orientation: .up, roi: CGRect(x: 0, y: 0, width: 1, height: 1))

            // Fallback center-screen ROI (for dark-screen phones photographed on desks) + rotated passes.
            if !self.hasUsefulDigitsOrBarcodes(best) {
                let centerCrop = self.runVisionPass(cgImage: prepared, orientation: .up, roi: CGRect(x: 0.14, y: 0.12, width: 0.72, height: 0.76))
                best = self.mergePasses(primary: best, secondary: centerCrop)
            }

            if !self.hasUsefulDigitsOrBarcodes(best) {
                for altOrientation in [CGImagePropertyOrientation.right, CGImagePropertyOrientation.left] {
                    let alt = self.runVisionPass(cgImage: prepared, orientation: altOrientation, roi: CGRect(x: 0, y: 0, width: 1, height: 1))
                    if self.hasUsefulDigitsOrBarcodes(alt) || (best.lines.isEmpty && !alt.lines.isEmpty) {
                        best = self.mergePasses(primary: best, secondary: alt)
                        if self.hasUsefulDigitsOrBarcodes(best) {
                            break
                        }
                    }
                }
            }

            let elapsedMs = Int((CFAbsoluteTimeGetCurrent() - started) * 1000.0)
            DispatchQueue.main.async {
                call.resolve([
                    "barcodes": best.barcodes,
                    "lines": best.lines,
                    "text": best.lines.joined(separator: "\n"),
                    "durationMs": elapsedMs,
                    "engine": "apple_vision"
                ])
            }
        }
    }

    private func prepareCgImage(_ image: UIImage, maxDimension: CGFloat) -> CGImage? {
        if image.imageOrientation == .up, let cg = image.cgImage {
            let maxSide = CGFloat(max(cg.width, cg.height))
            if maxSide <= maxDimension {
                return cg
            }
        }

        let pixelW = image.size.width * image.scale
        let pixelH = image.size.height * image.scale
        guard pixelW > 0, pixelH > 0 else { return image.cgImage }

        let maxSide = max(pixelW, pixelH)
        let ratio = maxSide > maxDimension ? (maxDimension / maxSide) : 1.0
        let targetSize = CGSize(
            width: max(1.0, floor(pixelW * ratio)),
            height: max(1.0, floor(pixelH * ratio))
        )

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
        let rendered = renderer.image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: targetSize))
            image.draw(in: CGRect(origin: .zero, size: targetSize))
        }
        return rendered.cgImage
    }

    private func runVisionPass(cgImage: CGImage, orientation: CGImagePropertyOrientation, roi: CGRect) -> (barcodes: [String], lines: [String]) {
        let barcodeRequest = VNDetectBarcodesRequest()
        let textRequest = VNRecognizeTextRequest()
        textRequest.recognitionLevel = .accurate
        textRequest.usesLanguageCorrection = false
        textRequest.recognitionLanguages = ["en-US"]
        if roi.width < 0.99 || roi.height < 0.99 {
            barcodeRequest.regionOfInterest = roi
            textRequest.regionOfInterest = roi
        }

        let handler = VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:])
        do {
            try handler.perform([barcodeRequest, textRequest])
        } catch {
            return ([], [])
        }

        var seenBarcodes = Set<String>()
        var barcodes: [String] = []
        let sortedBarcodes = (barcodeRequest.results ?? []).sorted { a, b in
            if abs(a.boundingBox.midY - b.boundingBox.midY) > 0.025 {
                return a.boundingBox.midY > b.boundingBox.midY
            }
            return a.boundingBox.minX < b.boundingBox.minX
        }
        for obs in sortedBarcodes {
            guard let payload = obs.payloadStringValue?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !payload.isEmpty,
                  !seenBarcodes.contains(payload) else {
                continue
            }
            seenBarcodes.insert(payload)
            barcodes.append(payload)
        }

        let sortedText = (textRequest.results ?? []).sorted { a, b in
            if abs(a.boundingBox.midY - b.boundingBox.midY) > 0.018 {
                return a.boundingBox.midY > b.boundingBox.midY
            }
            return a.boundingBox.minX < b.boundingBox.minX
        }

        var groupedRows: [[(minX: CGFloat, midY: CGFloat, text: String)]] = []
        for obs in sortedText {
            guard let candidate = obs.topCandidates(1).first?.string.trimmingCharacters(in: .whitespacesAndNewlines),
                  !candidate.isEmpty else {
                continue
            }
            let item = (minX: obs.boundingBox.minX, midY: obs.boundingBox.midY, text: candidate)
            if var lastRow = groupedRows.last,
               let anchorY = lastRow.first?.midY,
               abs(anchorY - item.midY) <= 0.018 {
                lastRow.append(item)
                lastRow.sort { $0.minX < $1.minX }
                groupedRows[groupedRows.count - 1] = lastRow
            } else {
                groupedRows.append([item])
            }
        }

        var lines: [String] = []
        for row in groupedRows {
            let joined = row.map { $0.text }.joined(separator: " ").trimmingCharacters(in: .whitespacesAndNewlines)
            if !joined.isEmpty {
                lines.append(joined)
            }
        }

        return (barcodes, lines)
    }

    private func hasUsefulDigitsOrBarcodes(_ pass: (barcodes: [String], lines: [String])) -> Bool {
        if pass.barcodes.contains(where: { val in
            val.filter { $0.isNumber }.count >= 14
        }) {
            return true
        }
        for line in pass.lines {
            let digits = line.filter { $0.isNumber }
            if digits.count >= 14 {
                return true
            }
        }
        return false
    }

    private func mergePasses(
        primary: (barcodes: [String], lines: [String]),
        secondary: (barcodes: [String], lines: [String])
    ) -> (barcodes: [String], lines: [String]) {
        var barcodes = primary.barcodes
        for b in secondary.barcodes where !barcodes.contains(b) {
            barcodes.append(b)
        }
        var lines = primary.lines
        for l in secondary.lines where !lines.contains(l) {
            lines.append(l)
        }
        return (barcodes, lines)
    }
}
