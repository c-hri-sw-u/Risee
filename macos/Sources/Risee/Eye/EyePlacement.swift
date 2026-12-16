import Foundation

/// Where the eye panel goes, as pure geometry (AppKit screen coordinates, y up).
enum EyePlacement {
    static let panelWidth: CGFloat = 200
    static let dockedSize = CGSize(width: 40, height: 48)
    static let snapDistance: CGFloat = 80

    /// The side to dock to when the panel is dropped at `frame`, if it is close enough to one.
    static func edge(forDropped frame: CGRect, in area: CGRect) -> EyeEdge? {
        if frame.minX - area.minX < snapDistance { return .left }
        if area.maxX - frame.maxX < snapDistance { return .right }
        return nil
    }

    /// `topLeft` is the remembered position. It is only adjusted here, never changed, so a panel
    /// pushed up by the bottom of the screen returns to its place when it gets shorter.
    static func frame(topLeft: CGPoint, contentHeight: CGFloat, edge: EyeEdge?, expanded: Bool,
                      in area: CGRect) -> CGRect {
        let size = edge != nil && !expanded
            ? dockedSize
            : CGSize(width: panelWidth, height: min(max(contentHeight, 40), 600))
        var x = topLeft.x
        switch edge {
        case .left: x = area.minX
        case .right: x = area.maxX - size.width
        case nil: break
        }
        x = min(max(x, area.minX), max(area.minX, area.maxX - size.width))
        let top = max(min(topLeft.y, area.maxY), min(area.maxY, area.minY + size.height))
        return CGRect(x: x, y: top - size.height, width: size.width, height: size.height)
    }
}
