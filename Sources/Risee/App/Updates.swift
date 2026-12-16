import AppKit
import Combine
import Sparkle

/// New versions, through Sparkle: it looks once a day, shows what is new, and installs it when asked.
/// An update found by itself never gets in the way: while the quick panel is open or text is read aloud
/// it only shows in the menu, and its window waits until that has been over for a moment.
@MainActor
final class Updates: NSObject, SPUStandardUserDriverDelegate {
    static let shared = Updates()

    private var controller: SPUStandardUpdaterController?
    private var watching: AnyCancellable?
    private var busy = false
    private var quiet: DispatchWorkItem?
    private static let pause: TimeInterval = 20
    /// The version found while Risee was in use, not shown yet
    private(set) var waiting: String?

    func start(busy: AnyPublisher<Bool, Never>) {
        // Not in a build without a feed and the public half of the signing key: updates couldn't be verified
        guard controller == nil,
              let feed = Bundle.main.object(forInfoDictionaryKey: "SUFeedURL") as? String, !feed.isEmpty,
              let key = Bundle.main.object(forInfoDictionaryKey: "SUPublicEDKey") as? String, !key.isEmpty
        else { return }
        watching = busy.removeDuplicates().sink { [weak self] on in
            MainActor.assumeIsolated { self?.changed(inUse: on) }
        }
        controller = SPUStandardUpdaterController(startingUpdater: true, updaterDelegate: nil, userDriverDelegate: self)
    }

    var available: Bool { controller != nil }
    var automatic: Bool {
        get { controller?.updater.automaticallyChecksForUpdates ?? false }
        set { controller?.updater.automaticallyChecksForUpdates = newValue }
    }

    /// Asked for by the user: answers at once, also when there is nothing new. Brings up the one that is waiting, too
    func check() { controller?.checkForUpdates(nil) }

    private func changed(inUse: Bool) {
        busy = inUse
        quiet?.cancel()
        quiet = nil
        guard !inUse, waiting != nil else { return }
        let show = DispatchWorkItem { [weak self] in
            MainActor.assumeIsolated {
                guard let self, !self.busy, self.waiting != nil else { return }
                self.check()
            }
        }
        quiet = show
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.pause, execute: show)
    }

    // MARK: Sparkle

    nonisolated var supportsGentleScheduledUpdateReminders: Bool { true }

    nonisolated func standardUserDriverShouldHandleShowingScheduledUpdate(_ update: SUAppcastItem, andInImmediateFocus immediateFocus: Bool) -> Bool {
        MainActor.assumeIsolated { !busy }
    }

    nonisolated func standardUserDriverWillHandleShowingUpdate(_ handleShowingUpdate: Bool, forUpdate update: SUAppcastItem, state: SPUUserUpdateState) {
        let version = update.displayVersionString
        MainActor.assumeIsolated { waiting = handleShowingUpdate ? nil : version }
    }

    nonisolated func standardUserDriverDidReceiveUserAttention(forUpdate update: SUAppcastItem) {
        MainActor.assumeIsolated { waiting = nil }
    }

    nonisolated func standardUserDriverWillFinishUpdateSession() {
        MainActor.assumeIsolated { waiting = nil }
    }
}
