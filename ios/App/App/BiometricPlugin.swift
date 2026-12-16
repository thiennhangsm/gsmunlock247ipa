import Foundation
import Capacitor
import LocalAuthentication

@objc(IUnlockBiometricPlugin)
public class IUnlockBiometricPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "IUnlockBiometricPlugin"
    public let jsName = "IUnlockBiometric"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticate", returnType: CAPPluginReturnPromise)
    ]

    @objc func isAvailable(_ call: CAPPluginCall) {
        let context = LAContext()
        var error: NSError?
        let available = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
        let biometryName: String
        switch context.biometryType {
        case .faceID:
            biometryName = "faceID"
        case .touchID:
            biometryName = "touchID"
        case .opticID:
            biometryName = "opticID"
        default:
            biometryName = "none"
        }
        call.resolve([
            "available": available,
            "biometryType": biometryName
        ])
    }

    @objc func authenticate(_ call: CAPPluginCall) {
        let reason = call.getString("reason") ?? "Verify Face ID to sign in to iUnlock Service"
        let context = LAContext()
        context.localizedCancelTitle = "Cancel"
        var error: NSError?

        let policy: LAPolicy = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
            ? .deviceOwnerAuthenticationWithBiometrics
            : .deviceOwnerAuthentication

        guard context.canEvaluatePolicy(policy, error: &error) else {
            call.reject(error?.localizedDescription ?? "Face ID is unavailable on this device")
            return
        }

        context.evaluatePolicy(policy, localizedReason: reason) { success, evalError in
            DispatchQueue.main.async {
                if success {
                    call.resolve(["verified": true])
                } else {
                    call.reject(evalError?.localizedDescription ?? "Face ID verification failed")
                }
            }
        }
    }
}
