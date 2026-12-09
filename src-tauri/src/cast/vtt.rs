//! Moves WebVTT subtitles in time, to compensate a device that shows them early
//! or late.

/// `HH:MM:SS.mmm` or `MM:SS.mmm`.
fn parse(time: &str) -> Option<i64> {
    let (clock, millis) = time.split_once('.')?;
    let mut seconds = 0;
    for part in clock.split(':') {
        seconds = seconds * 60 + part.parse::<i64>().ok()?;
    }
    Some(seconds * 1000 + millis.parse::<i64>().ok()?)
}

fn format(millis: i64) -> String {
    let millis = millis.max(0);
    let seconds = millis / 1000;
    format!(
        "{:02}:{:02}:{:02}.{:03}",
        seconds / 3600,
        seconds / 60 % 60,
        seconds % 60,
        millis % 1000
    )
}

fn shift_line(line: &str, offset: i64) -> Option<String> {
    let (start, rest) = line.split_once("-->")?;
    let rest = rest.trim_start();
    // Position settings may follow the end time.
    let (end, settings) = rest.split_at(rest.find(char::is_whitespace).unwrap_or(rest.len()));
    let start = parse(start.trim())? + offset;
    let end = parse(end)? + offset;
    Some(format!("{} --> {}{settings}", format(start), format(end)))
}

/// Positive offsets show the subtitles later.
pub fn shift(text: &str, offset_millis: i64) -> String {
    let mut out = String::with_capacity(text.len());
    for line in text.lines() {
        match shift_line(line, offset_millis) {
            Some(shifted) => out.push_str(&shifted),
            None => out.push_str(line),
        }
        out.push('\n');
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn moves_cue_times_and_keeps_the_rest() {
        let text = "WEBVTT\r\n\r\n1\r\n00:00:01.000 --> 00:00:03.500 line:80%\r\nOlá -> mundo\r\n\r\n59:59.900 --> 01:00:02.000\r\nFim\r\n";
        assert_eq!(
            shift(text, -2000),
            "WEBVTT\n\n1\n00:00:00.000 --> 00:00:01.500 line:80%\nOlá -> mundo\n\n00:59:57.900 --> 01:00:00.000\nFim\n"
        );
        assert!(shift(text, 500).contains("01:00:00.400 --> 01:00:02.500"));
    }
}
