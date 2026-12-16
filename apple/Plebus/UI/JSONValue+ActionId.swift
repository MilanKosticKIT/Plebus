import PlebusKit

extension JSONValue {
    /// The button id inside an action (`{"e":"button","id":"build.pick:woodcutter"}`), for
    /// accessibility identifiers of the UI tests; "" when there is none.
    var actionId: String {
        self["id"]?.stringValue ?? ""
    }
}
