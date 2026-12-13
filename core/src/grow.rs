//! 养成：开宝箱、合成、镶符文、上阵、天赋……（2d 写；现在只占位，没有玩家操作的局走不到这里）。

use crate::game::Game;
use crate::state::Pack;
use crate::tower::AUTO_FEATS;
use serde_json::Value;

impl Game {
    pub fn open_single_pack(&mut self, _pk: &Pack, _is_auto: bool) -> Value {
        todo!("开宝箱：第 2 步的养成那一块")
    }
    pub fn auto_run(&mut self) {
        if AUTO_FEATS.iter().any(|id| self.auto_on(id)) {
            todo!("天赋解锁的自动化：第 2 步的养成那一块")
        }
    }
}
