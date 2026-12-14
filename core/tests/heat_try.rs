//! 升难度试算：不碰这一局，难度高了拦得少。
use tower::fx::fx;
use tower::game::Game;

#[test]
fn heat_try_leaves_game_alone_and_harder_is_worse() {
    let mut g = Game::from_json(include_str!("../../content/tower.json"), 7).unwrap();
    for _ in 0..3000 {
        g.step(fx(0.1));
    }
    let before = serde_json::to_string(&g.s).unwrap();
    let easy = g.heat_try(fx(0.0));
    let hard = g.heat_try(fx(15.0));
    assert_eq!(serde_json::to_string(&g.s).unwrap(), before, "试算改了局面");
    assert_eq!(easy, g.heat_try(fx(0.0)), "同一局面算两次要一样");
    assert!(easy["rate"].as_f64().unwrap() > hard["rate"].as_f64().unwrap());
    assert_eq!(hard["bossDown"], true);
}
