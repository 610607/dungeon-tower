use card_rules::{compare, Kind::*, Preference::*, Rows, Schema, Spec};
use serde_json::{from_value, json};

#[test]
fn trick_taking_deck() {
    let schema = Schema(&[("suit", Scalar), ("pip", Number), ("sets", List)]);
    let rows: Rows = from_value(json!({
        "a":{"suit":"clubs","pip":10,"sets":["red","black"]},
        "b":{"suit":"clubs","pip":2,"sets":["black"]},
        "c":{"suit":"hearts","pip":3,"sets":[]}
    }))
    .unwrap();
    let q:Spec=from_value(json!({"groups":["suit"],"sort":"pip","filters":[{"field":"sets","op":"has","value":"black"}]})).unwrap();
    let view = schema.query(&rows, &q).unwrap();
    assert_eq!(view["children"][0]["keys"], json!(["b", "a"]));
    let edit = schema.edit(
        &rows,
        json!({"hand":{"entries":["c"]},"entry":{"entries":view["keys"]},"to":[]}),
    );
    assert_eq!(edit["tree"]["keys"], json!(["c", "b", "a"]));
    assert_eq!(schema.facets(&rows)["pip"]["values"], json!([2, 3, 10]));
    for (rule, expected) in [(Higher, 1), (Lower, -1)] {
        assert_eq!(
            compare(&rows["a"], &rows["b"], &[("pip", rule)])["pip"],
            expected
        );
    }
    assert!(schema
        .query(&rows, &from_value(json!({"sort":"unknown"})).unwrap())
        .is_err());
}

#[test]
fn scoped_query_preserves_reference_order() {
    let schema = Schema(&[("colors", List)]);
    let rows: Rows = from_value(
        json!({"x":{"colors":["red"]},"y":{"colors":["blue"]},"z":{"colors":["green"]}}),
    )
    .unwrap();
    let q:Spec=from_value(json!({"scope":["z","y","x","x","absent"],"filters":[{"field":"colors","op":"in","value":["red","green"]}]})).unwrap();
    assert_eq!(schema.query(&rows, &q).unwrap()["keys"], json!(["z", "x"]));
}
