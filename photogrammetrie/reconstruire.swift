// Reconstruit un modèle 3D à partir d'un dossier de photos avec Object Capture (Apple).
// Usage : swift reconstruire.swift <dossier-photos> <modele.usdz> [preview|reduced|medium|full]
import Foundation
import RealityKit

func fail(_ message: String) -> Never {
    FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
    exit(1)
}

let args = CommandLine.arguments
guard args.count >= 3 else {
    fail("Usage : swift reconstruire.swift <dossier-photos> <modele.usdz> [preview|reduced|medium|full]")
}
let input = URL(fileURLWithPath: args[1], isDirectory: true)
let output = URL(fileURLWithPath: args[2])
let levels: [String: PhotogrammetrySession.Request.Detail] = [
    "preview": .preview, "reduced": .reduced, "medium": .medium, "full": .full,
]
let levelName = args.count > 3 ? args[3] : "medium"
guard let detail = levels[levelName] else { fail("Niveau inconnu : \(levelName)") }
guard PhotogrammetrySession.isSupported else { fail("Ce Mac ne prend pas en charge la reconstruction 3D.") }

let extensions: Set<String> = ["jpg", "jpeg", "heic", "png"]
let photos = (try? FileManager.default.contentsOfDirectory(at: input, includingPropertiesForKeys: nil))?
    .filter { extensions.contains($0.pathExtension.lowercased()) } ?? []
guard photos.count >= 10 else {
    fail("Il faut au moins 10 photos (30 ou plus conseillé) dans \(input.path) : \(photos.count) trouvée(s).")
}

do {
    let session = try PhotogrammetrySession(input: input)
    try session.process(requests: [.modelFile(url: output, detail: detail)])
    print("Reconstruction de \(photos.count) photos, patientez…")
    for try await event in session.outputs {
        switch event {
        case .requestProgress(_, let fraction):
            print("\r\(Int(fraction * 100)) %", terminator: "")
            fflush(stdout)
        case .requestError(_, let error):
            fail("\nÉchec : \(error.localizedDescription). Ajoutez des photos nettes qui se recouvrent davantage.")
        case .processingComplete:
            print("\nModèle créé : \(output.path)")
            exit(0)
        case .processingCancelled:
            fail("\nReconstruction annulée.")
        default:
            break
        }
    }
} catch {
    fail("Erreur : \(error.localizedDescription)")
}
