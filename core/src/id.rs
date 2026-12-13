//! 名字换编号：内容里的 id（道具、小怪、首领、词条、天赋……）读入时登记一次，换成 `Id`。
//!
//! `Id` 指向登记表里的一格（编号 + 名字），比较和当表键都只看编号，不再逐字比、逐字算散列；
//! 要名字时直接拿（`Deref` 到 `str`），存档和给网页的局面里照旧写名字，格式不变。
//! 登记表只增不减，同一个名字永远是同一个编号；只登记内容里的名字和代码里写死的名字（`id!`），
//! 带 uid 的键（`src_key` 这类）不登记，照旧用字符串。

use std::collections::HashMap;
use std::fmt;
use std::hash::{BuildHasherDefault, Hash, Hasher};
use std::sync::{Mutex, OnceLock};

/// 登记表里的一格。
pub struct Sym {
    pub n: u32,
    pub s: &'static str,
}

/// 一个登记过的名字。
#[derive(Clone, Copy)]
pub struct Id(&'static Sym);

fn table() -> &'static Mutex<HashMap<&'static str, Id>> {
    static T: OnceLock<Mutex<HashMap<&'static str, Id>>> = OnceLock::new();
    T.get_or_init(Default::default)
}

impl Id {
    /// 按名字取编号，没登记过就登记。
    pub fn of(s: &str) -> Id {
        let mut t = table().lock().unwrap_or_else(|e| e.into_inner());
        if let Some(&id) = t.get(s) {
            return id;
        }
        let s: &'static str = Box::leak(s.to_owned().into_boxed_str());
        let id = Id(Box::leak(Box::new(Sym {
            n: t.len() as u32,
            s,
        })));
        t.insert(s, id);
        id
    }
    /// 登记过才给（不登记新名字，查询入口用：网页传来的名字可能是乱写的）。
    pub fn find(s: &str) -> Option<Id> {
        table()
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(s)
            .copied()
    }
    #[inline]
    pub fn n(self) -> u32 {
        self.0.n
    }
    #[inline]
    pub fn as_str(self) -> &'static str {
        self.0.s
    }
}

/// 代码里写死的名字：每处只登记一次（之后直接拿）。
#[macro_export]
macro_rules! id {
    ($s:expr) => {{
        static C: std::sync::OnceLock<$crate::id::Id> = std::sync::OnceLock::new();
        *C.get_or_init(|| $crate::id::Id::of($s))
    }};
}

impl Default for Id {
    fn default() -> Id {
        crate::id!("")
    }
}

impl std::ops::Deref for Id {
    type Target = str;
    #[inline]
    fn deref(&self) -> &str {
        self.0.s
    }
}
impl AsRef<str> for Id {
    fn as_ref(&self) -> &str {
        self.0.s
    }
}

impl PartialEq for Id {
    #[inline]
    fn eq(&self, o: &Id) -> bool {
        self.0.n == o.0.n
    }
}
impl Eq for Id {}
impl PartialEq<str> for Id {
    fn eq(&self, o: &str) -> bool {
        self.0.s == o
    }
}
impl PartialEq<&str> for Id {
    fn eq(&self, o: &&str) -> bool {
        self.0.s == *o
    }
}
impl PartialEq<String> for Id {
    fn eq(&self, o: &String) -> bool {
        self.0.s == o.as_str()
    }
}
impl PartialEq<Id> for str {
    fn eq(&self, o: &Id) -> bool {
        self == o.0.s
    }
}
impl PartialEq<Id> for &str {
    fn eq(&self, o: &Id) -> bool {
        *self == o.0.s
    }
}
impl PartialEq<Id> for String {
    fn eq(&self, o: &Id) -> bool {
        self.as_str() == o.0.s
    }
}
impl Hash for Id {
    #[inline]
    fn hash<H: Hasher>(&self, h: &mut H) {
        h.write_u32(self.0.n);
    }
}
/// 排序照名字排（和换编号以前一样）。
impl Ord for Id {
    fn cmp(&self, o: &Id) -> std::cmp::Ordering {
        if self == o {
            std::cmp::Ordering::Equal
        } else {
            self.0.s.cmp(o.0.s)
        }
    }
}
impl PartialOrd for Id {
    fn partial_cmp(&self, o: &Id) -> Option<std::cmp::Ordering> {
        Some(self.cmp(o))
    }
}
impl fmt::Display for Id {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str(self.0.s)
    }
}
impl fmt::Debug for Id {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        fmt::Debug::fmt(self.0.s, f)
    }
}
impl From<&str> for Id {
    fn from(s: &str) -> Id {
        Id::of(s)
    }
}
impl From<&String> for Id {
    fn from(s: &String) -> Id {
        Id::of(s)
    }
}
impl From<String> for Id {
    fn from(s: String) -> Id {
        Id::of(&s)
    }
}
impl From<Id> for String {
    fn from(s: Id) -> String {
        s.0.s.to_string()
    }
}
impl From<Id> for serde_json::Value {
    fn from(s: Id) -> serde_json::Value {
        serde_json::Value::String(s.0.s.to_string())
    }
}

impl serde::Serialize for Id {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(self.0.s)
    }
}
impl<'de> serde::Deserialize<'de> for Id {
    fn deserialize<D: serde::Deserializer<'de>>(d: D) -> Result<Id, D::Error> {
        struct V;
        impl serde::de::Visitor<'_> for V {
            type Value = Id;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("名字")
            }
            fn visit_str<E: serde::de::Error>(self, s: &str) -> Result<Id, E> {
                Ok(Id::of(s))
            }
        }
        d.deserialize_str(V)
    }
}

/// 编号当键的散列：编号乘一个奇数再转一下，不逐字算。
#[derive(Default, Clone, Copy)]
pub struct IdHasher(u64);
impl Hasher for IdHasher {
    #[inline]
    fn write(&mut self, b: &[u8]) {
        // 只有 Id 用它；别的类型来了也给个能用的结果
        for &x in b {
            self.0 = (self.0.rotate_left(5) ^ x as u64).wrapping_mul(0x51_7c_c1_b7_27_22_0a_95);
        }
    }
    #[inline]
    fn write_u32(&mut self, n: u32) {
        self.0 = (self.0 ^ n as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15);
    }
    #[inline]
    fn finish(&self) -> u64 {
        self.0.rotate_left(26)
    }
}
pub type IdHash = BuildHasherDefault<IdHasher>;

/// 名字当键的表（按放进去的先后排，和 `data::Map` 一样）。
pub type IdMap<T> = indexmap::IndexMap<Id, T, IdHash>;

/// 能当名字查表的：`Id` 直接用；字符串查登记表（没登记过的名字哪张表里都没有）。
pub trait Key {
    fn key(&self) -> Option<Id>;
}
impl Key for Id {
    #[inline]
    fn key(&self) -> Option<Id> {
        Some(*self)
    }
}
impl Key for str {
    fn key(&self) -> Option<Id> {
        Id::find(self)
    }
}
impl Key for String {
    fn key(&self) -> Option<Id> {
        Id::find(self)
    }
}
impl<K: Key + ?Sized> Key for &K {
    #[inline]
    fn key(&self) -> Option<Id> {
        (**self).key()
    }
}

/// 按名字查（`Id` 或字符串都行）。
pub trait IdMapExt<T> {
    fn at(&self, k: impl Key) -> Option<&T>;
    fn at_mut(&mut self, k: impl Key) -> Option<&mut T>;
    fn has(&self, k: impl Key) -> bool {
        self.at(k).is_some()
    }
}
impl<T> IdMapExt<T> for IdMap<T> {
    #[inline]
    fn at(&self, k: impl Key) -> Option<&T> {
        self.get(&k.key()?)
    }
    #[inline]
    fn at_mut(&mut self, k: impl Key) -> Option<&mut T> {
        self.get_mut(&k.key()?)
    }
}
