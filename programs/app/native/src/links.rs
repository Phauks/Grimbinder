//! A link that asks for a call to run here carries nothing by itself: the small window
//! (programs/call-host/window) asks the person at this computer first, once for each link.

use serde::Serialize;

#[derive(Default)]
pub struct Links {
    /// How many links have asked, so an answer is only for the question that was on the screen.
    count: u32,
    waiting: Option<Asked>,
    /// The call that runs here came from a link, so the small window is where it shows.
    ours: bool,
}

pub struct Asked {
    id: u32,
    pub code: String,
    pub key: String,
}

/// What the small window asks about.
#[derive(Debug, PartialEq, Serialize)]
pub struct Question {
    id: u32,
    code: String,
    /// Another call runs here, which this one would take the place of.
    instead: bool,
}

/// What closing the small window does.
#[derive(Debug, PartialEq)]
pub enum Closing {
    /// It was a no, and the call that ran before the question goes on in the window.
    Stays,
    /// The call it shows moves to our servers.
    Stops,
    /// Nothing else changes.
    Goes,
}

impl Links {
    pub fn ask(&mut self, code: &str, key: &str) {
        self.count += 1;
        self.waiting = Some(Asked {
            id: self.count,
            code: code.into(),
            key: key.into(),
        });
    }

    pub fn question(&self, carrying: bool) -> Option<Question> {
        self.waiting.as_ref().map(|asked| Question {
            id: asked.id,
            code: asked.code.clone(),
            instead: carrying,
        })
    }

    /// The link a yes is for. A newer one asks again.
    pub fn yes(&mut self, id: u32) -> Option<Asked> {
        let asked = self.waiting.take_if(|asked| asked.id == id)?;
        self.ours = true;
        Some(asked)
    }

    /// Whether the call that runs here shows in the small window.
    pub fn shows(&self, carrying: bool) -> bool {
        self.ours && carrying
    }

    /// The page in the app's own window started a call for the game it has open.
    pub fn page_carries(&mut self) {
        self.ours = false;
    }

    /// Cancel, or the small window closing: a no to a question it asks.
    pub fn close(&mut self, carrying: bool) -> Closing {
        let asked = self.waiting.take().is_some();
        match (self.shows(carrying), asked) {
            (true, true) => Closing::Stays,
            (true, false) => Closing::Stops,
            (false, _) => Closing::Goes,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn asking() -> Links {
        let mut links = Links::default();
        links.ask("670214", "a-key");
        links
    }

    #[test]
    fn a_link_only_asks_until_someone_says_yes() {
        let mut links = asking();
        let question = links.question(false).unwrap();
        assert_eq!((question.id, question.instead), (1, false));
        assert!(!links.shows(false));
        let asked = links.yes(1).unwrap();
        assert_eq!((asked.code.as_str(), asked.key.as_str()), ("670214", "a-key"));
        assert!(links.yes(1).is_none());
        assert_eq!(links.question(true), None);
    }

    #[test]
    fn a_yes_is_only_for_the_link_that_was_shown() {
        let mut links = asking();
        links.ask("111222", "b-key");
        assert!(links.yes(1).is_none());
        assert_eq!(links.yes(2).unwrap().code, "111222");
    }

    #[test]
    fn a_no_leaves_a_running_call_alone() {
        let mut links = asking();
        links.yes(1);
        links.ask("111222", "b-key");
        assert!(links.question(true).unwrap().instead);
        assert_eq!(links.close(true), Closing::Stays);
        assert_eq!(links.close(true), Closing::Stops);

        // One the app's own page started shows there, not in the small window.
        links.page_carries();
        links.ask("111222", "c-key");
        assert_eq!(links.close(true), Closing::Goes);
        assert_eq!(links.question(true), None);
    }
}
