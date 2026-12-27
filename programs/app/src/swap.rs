//! Updates a copy of the app that was unzipped, not installed (`portable.txt`): the new zip's files
//! take the old ones' places. Windows won't write over a program that runs, but lets it be renamed.

use std::fs::{self, File};
use std::io::{self, Cursor, Error, copy};
use std::path::{Path, PathBuf};

const NEW: &str = "new";
const OLD: &str = "old";

fn beside(file: &Path, ending: &str) -> PathBuf {
    let mut name = file.as_os_str().to_owned();
    name.push(".");
    name.push(ending);
    name.into()
}

/// Puts the zip's files in `folder`. All are written out before the first one is swapped, and a
/// swap that fails puts back what it moved, so the app always opens again.
pub fn swap(folder: &Path, zip: &[u8]) -> io::Result<()> {
    let mut zip = zip::ZipArchive::new(Cursor::new(zip)).map_err(Error::other)?;
    let mut files = Vec::new();
    for i in 0..zip.len() {
        let mut from = zip.by_index(i).map_err(Error::other)?;
        // The zip holds one folder with the files in it, and nothing deeper.
        let inside = from
            .enclosed_name()
            .ok_or_else(|| Error::other("a file outside the zip's folder"))?;
        if from.is_dir() || inside.components().count() != 2 {
            continue;
        }
        let file = folder.join(inside.file_name().unwrap_or_default());
        copy(&mut from, &mut File::create(beside(&file, NEW))?)?;
        files.push(file);
    }
    let mut done = Vec::new();
    for file in &files {
        let step = || {
            let old = beside(file, OLD);
            if file.exists() {
                fs::rename(file, &old)?;
            }
            fs::rename(beside(file, NEW), file).inspect_err(|_| _ = fs::rename(&old, file))
        };
        if let Err(e) = step() {
            for file in done {
                _ = fs::rename(beside(file, OLD), file);
            }
            return Err(e);
        }
        done.push(file);
    }
    Ok(())
}

/// Clears what the last update left, as the program that ran then couldn't delete itself.
pub fn tidy(folder: &Path) {
    for file in fs::read_dir(folder).into_iter().flatten().flatten() {
        let path = file.path();
        if path.extension().is_some_and(|end| end == OLD || end == NEW) {
            _ = fs::remove_file(path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn zip(files: &[(&str, &str)]) -> Vec<u8> {
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (name, words) in files {
            zip.start_file(*name, zip::write::SimpleFileOptions::default())
                .unwrap();
            zip.write_all(words.as_bytes()).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    fn folder(name: &str) -> PathBuf {
        let folder =
            std::env::temp_dir().join(format!("saloon-swap-{name}-{}", std::process::id()));
        _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(folder.join("data")).unwrap();
        fs::write(folder.join("App.exe"), "one").unwrap();
        fs::write(folder.join("data/kept"), "mine").unwrap();
        folder
    }

    #[test]
    fn swaps_the_files_and_keeps_the_data() {
        let folder = folder("swaps");
        let new = [
            ("App/App.exe", "two"),
            ("App/engine.exe", "new"),
            ("App/data/kept", "theirs"),
        ];
        swap(&folder, &zip(&new)).unwrap();
        let read = |name: &str| fs::read_to_string(folder.join(name)).unwrap();
        assert_eq!(
            (read("App.exe").as_str(), read("engine.exe").as_str()),
            ("two", "new")
        );
        assert_eq!(read("data/kept"), "mine");
        assert_eq!(read("App.exe.old"), "one");
        tidy(&folder);
        assert!(!folder.join("App.exe.old").exists());
        // Again, over what the first one left.
        swap(&folder, &zip(&[("App/App.exe", "three")])).unwrap();
        assert_eq!(read("App.exe"), "three");
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn puts_everything_back_when_one_file_fails() {
        let folder = folder("fails");
        // Nothing can be renamed over a folder with something in it.
        fs::create_dir_all(folder.join("b.old/in-the-way")).unwrap();
        fs::write(folder.join("b"), "one").unwrap();
        swap(&folder, &zip(&[("App/App.exe", "two"), ("App/b", "two")])).unwrap_err();
        assert_eq!(fs::read_to_string(folder.join("App.exe")).unwrap(), "one");
        assert_eq!(fs::read_to_string(folder.join("b")).unwrap(), "one");
        assert!(swap(&folder, b"not a zip").is_err());
        fs::remove_dir_all(folder).unwrap();
    }
}
