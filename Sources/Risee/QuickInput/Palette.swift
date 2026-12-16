import SwiftUI

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: alpha)
    }
    init(r: Double, g: Double, b: Double, a: Double = 1) {
        self.init(.sRGB, red: r / 255, green: g / 255, blue: b / 255, opacity: a)
    }
}

/// Colours from variables.css (the "monochrome" theme), light and dark.
struct QIPalette {
    let inputBg, inputBorder, inputText, placeholder, inputShadow: Color
    let boardBg, boardShadow: Color
    let capsuleActive, capsuleSelected, capsuleDefault: Color
    let textActive, textSelected, textDefault: Color
    let markerActive, markerInactive: Color
    let buttonText, buttonTextHover, buttonBgHover: Color
    let instructionBg, instructionText: Color

    var capsuleHover: Color { capsuleSelected }
    var chain: Color { capsuleDefault }
    var markerShadow: Color { instructionBg }

    static let light = QIPalette(
        inputBg: Color(hex: 0xFFFFFF, alpha: 0xEE / 255), inputBorder: Color(r: 200, g: 200, b: 200, a: 0.2),
        inputText: Color(hex: 0x1A1A1A), placeholder: Color(hex: 0x888888), inputShadow: .white,
        boardBg: Color(r: 220, g: 220, b: 220, a: 0.2), boardShadow: Color(r: 80, g: 80, b: 80, a: 0.2),
        capsuleActive: Color(hex: 0x1A1A1A), capsuleSelected: Color(hex: 0xBBBBBB), capsuleDefault: .white,
        textActive: .white, textSelected: Color(hex: 0x1A1A1A), textDefault: Color(hex: 0x333333),
        markerActive: Color(hex: 0x1A1A1A), markerInactive: Color(hex: 0xBBBBBB),
        buttonText: Color(hex: 0x888888), buttonTextHover: Color(hex: 0x1A1A1A), buttonBgHover: Color.black.opacity(0.08),
        instructionBg: Color(r: 220, g: 220, b: 220, a: 0.95), instructionText: Color(hex: 0x555555))

    static let dark = QIPalette(
        inputBg: Color(hex: 0x1A1A1A, alpha: 0xEE / 255), inputBorder: Color(r: 30, g: 30, b: 30, a: 0.2),
        inputText: Color(hex: 0xF0F0F0), placeholder: Color(hex: 0x777777), inputShadow: Color(hex: 0x1A1A1A),
        boardBg: Color(r: 60, g: 60, b: 60, a: 0.2), boardShadow: Color(r: 200, g: 200, b: 200, a: 0.2),
        capsuleActive: Color(hex: 0xCCCCCC), capsuleSelected: Color(hex: 0x666666), capsuleDefault: Color(hex: 0x1A1A1A),
        textActive: Color(hex: 0x1A1A1A), textSelected: .white, textDefault: Color(hex: 0xBBBBBB),
        markerActive: Color(hex: 0xCCCCCC), markerInactive: Color(hex: 0x444444),
        buttonText: Color(hex: 0x777777), buttonTextHover: Color(hex: 0xF0F0F0), buttonBgHover: Color.white.opacity(0.1),
        instructionBg: Color(r: 44, g: 44, b: 44, a: 0.95), instructionText: Color(hex: 0x888888))

    static func forScheme(_ scheme: ColorScheme) -> QIPalette { scheme == .dark ? .dark : .light }
}
