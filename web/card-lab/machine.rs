//! 牌桌和样机共用的独立 WASM 入口。只传整数，正式游戏依赖仍锁定原版本。
use machine::Registry;
use std::cell::RefCell;

thread_local! {
    static GRAPH: RefCell<Registry> = RefCell::default();
    static EVENTS: RefCell<Vec<(u32,u32)>> = const {RefCell::new(Vec::new())};
}
#[no_mangle]
pub extern "C" fn define(key: u32, count: u32) -> bool {
    GRAPH.with_borrow_mut(|r| r.define(key, count, 0).is_ok())
}
#[no_mangle]
pub extern "C" fn edge(key: u32, from: u32, event: u32, to: u32) -> bool {
    GRAPH.with_borrow_mut(|r| r.edge(key, from, event, to).is_ok())
}
#[no_mangle]
pub extern "C" fn seal() -> bool {
    GRAPH.with_borrow_mut(|r| r.seal().is_ok())
}
#[no_mangle]
pub extern "C" fn bind(key: u32, id: u32) -> bool {
    GRAPH.with_borrow_mut(|r| r.bind(key, id).is_ok())
}
#[no_mangle]
pub extern "C" fn dispose(id: u32) -> bool {
    GRAPH.with_borrow_mut(|r| r.dispose(id))
}
#[no_mangle]
pub extern "C" fn state(id: u32) -> u32 {
    GRAPH.with_borrow(|r| r.state(id).unwrap_or(u32::MAX))
}
#[no_mangle]
pub extern "C" fn stage(id: u32, event: u32) {
    EVENTS.with_borrow_mut(|v| v.push((id, event)))
}
#[no_mangle]
pub extern "C" fn dispatch() -> bool {
    EVENTS.with_borrow_mut(|v| {
        let ok = GRAPH.with_borrow_mut(|r| r.dispatch(v).is_ok());
        v.clear();
        ok
    })
}
