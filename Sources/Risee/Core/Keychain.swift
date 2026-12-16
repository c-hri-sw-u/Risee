import Foundation
import Security

/// API keys live in the login Keychain, never in the JSON config.
enum Keychain {
    private static let service = "com.chriswu.risee.apikey"

    /// The key for reading aloud with Google Cloud. Accounts of the text providers are their raw values.
    static let googleSpeech = "googleCloudSpeech"

    static func apiKey(for provider: ProviderKind) -> String? { key(account: provider.rawValue) }
    static func setAPIKey(_ key: String?, for provider: ProviderKind) { setKey(key, account: provider.rawValue) }

    static func key(account: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data else { return nil }
        let value = String(data: data, encoding: .utf8)
        return (value?.isEmpty ?? true) ? nil : value
    }

    static func setKey(_ key: String?, account: String) {
        let base: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        SecItemDelete(base as CFDictionary)
        guard let key, !key.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        var add = base
        add[kSecValueData as String] = Data(key.trimmingCharacters(in: .whitespacesAndNewlines).utf8)
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }
}
