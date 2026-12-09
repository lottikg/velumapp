//! Wire format of Google Cast (CASTV2): each message is a 4-byte length followed
//! by a small protobuf `CastMessage` carrying a JSON payload. Only the six fields
//! used here are encoded, which avoids a code generator.

use tokio::io::{AsyncRead, AsyncReadExt};

/// Devices never send more than this; anything larger is not a cast message.
const MAX_FRAME: u32 = 64 * 1024;

#[derive(Debug, Clone, PartialEq)]
pub struct Message {
    pub source: String,
    pub destination: String,
    pub namespace: String,
    pub payload: String,
}

fn varint(out: &mut Vec<u8>, mut value: u64) {
    while value >= 0x80 {
        out.push(value as u8 | 0x80);
        value >>= 7;
    }
    out.push(value as u8);
}

fn text(out: &mut Vec<u8>, field: u8, value: &str) {
    out.push(field << 3 | 2);
    varint(out, value.len() as u64);
    out.extend_from_slice(value.as_bytes());
}

/// A complete frame, length included.
pub fn encode(message: &Message) -> Vec<u8> {
    // Field 1: protocol version, always CASTV2_1_0.
    let mut body = vec![0x08, 0];
    text(&mut body, 2, &message.source);
    text(&mut body, 3, &message.destination);
    text(&mut body, 4, &message.namespace);
    // Field 5: the payload is a string.
    body.extend([0x28, 0]);
    text(&mut body, 6, &message.payload);

    let mut frame = (body.len() as u32).to_be_bytes().to_vec();
    frame.append(&mut body);
    frame
}

fn read_varint(data: &mut &[u8]) -> Option<u64> {
    let mut value = 0;
    for shift in (0..64).step_by(7) {
        let (&byte, rest) = data.split_first()?;
        *data = rest;
        value |= u64::from(byte & 0x7f) << shift;
        if byte < 0x80 {
            return Some(value);
        }
    }
    None
}

pub fn decode(mut data: &[u8]) -> Option<Message> {
    let mut message = Message {
        source: String::new(),
        destination: String::new(),
        namespace: String::new(),
        payload: String::new(),
    };
    while !data.is_empty() {
        let tag = read_varint(&mut data)?;
        match tag & 7 {
            0 => {
                read_varint(&mut data)?;
            }
            2 => {
                let length = usize::try_from(read_varint(&mut data)?).ok()?;
                if length > data.len() {
                    return None;
                }
                let (value, rest) = data.split_at(length);
                data = rest;
                let target = match tag >> 3 {
                    2 => &mut message.source,
                    3 => &mut message.destination,
                    4 => &mut message.namespace,
                    6 => &mut message.payload,
                    _ => continue,
                };
                *target = String::from_utf8(value.to_vec()).ok()?;
            }
            _ => return None,
        }
    }
    Some(message)
}

/// Not cancel safe: read from a task of its own.
pub async fn read(stream: &mut (impl AsyncRead + Unpin)) -> std::io::Result<Message> {
    let invalid = || std::io::Error::new(std::io::ErrorKind::InvalidData, "not a cast message");
    let length = stream.read_u32().await?;
    if length > MAX_FRAME {
        return Err(invalid());
    }
    let mut body = vec![0; length as usize];
    stream.read_exact(&mut body).await?;
    decode(&body).ok_or_else(invalid)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_as_the_protobuf_definition() {
        let message = Message {
            source: "a".into(),
            destination: "b".into(),
            namespace: "n".into(),
            payload: "{}".into(),
        };
        assert_eq!(
            encode(&message),
            [
                0, 0, 0, 17, 0x08, 0, 0x12, 1, b'a', 0x1a, 1, b'b', 0x22, 1, b'n', 0x28, 0, 0x32,
                2, b'{', b'}'
            ]
        );
    }

    #[test]
    fn decodes_what_it_encodes_even_when_long() {
        let message = Message {
            source: "sender-0".into(),
            destination: "receiver-0".into(),
            namespace: "urn:x".into(),
            payload: "ç".repeat(500),
        };
        assert_eq!(decode(&encode(&message)[4..]), Some(message));
        assert_eq!(decode(&[0x32, 200, 1]), None);
    }
}
