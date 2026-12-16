import UIKit
import Capacitor

@objc(AppViewController)
public class AppViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(IUnlockBiometricPlugin())
        bridge?.registerPluginInstance(IUnlockImeiOcrPlugin())
    }
}
