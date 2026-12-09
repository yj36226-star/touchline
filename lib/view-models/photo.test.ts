import { describe, expect, it } from "vitest";
import { commonsImageSrc } from "./photo";

const THUMB =
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Gabriel_Magalhaes_%28cropped%29.jpg/500px-Gabriel_Magalhaes_%28cropped%29.jpg";
const ORIGINAL =
  "https://upload.wikimedia.org/wikipedia/commons/e/e4/Levi_Colwill_%28cropped%29.png";

describe("commonsImageSrc", () => {
  it("썸네일은 더 작은 표준 폭으로 바꾼다", () => {
    expect(commonsImageSrc(THUMB, 120)).toBe(
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Gabriel_Magalhaes_%28cropped%29.jpg/120px-Gabriel_Magalhaes_%28cropped%29.jpg",
    );
  });

  it("저장된 폭보다 크게 요청하지 않는다", () => {
    expect(commonsImageSrc(THUMB.replace("/500px-", "/250px-"), 500)).toBe(
      THUMB.replace("/500px-", "/250px-"),
    );
    expect(commonsImageSrc(THUMB, 500)).toBe(THUMB);
  });

  it("원본 주소는 그대로 쓴다", () => {
    expect(commonsImageSrc(ORIGINAL, 120)).toBe(ORIGINAL);
  });

  it("잘라서 우리 서버에 둔 사진이 있으면 그 주소를 쓴다 (썸네일·원본 주소 모두)", () => {
    const thumb =
      "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Florian_Wirtz_04012026_%284%29.jpg/500px-Florian_Wirtz_04012026_%284%29.jpg";
    const original =
      "https://upload.wikimedia.org/wikipedia/commons/8/8d/Florian_Wirtz_04012026_%284%29.jpg";
    expect(commonsImageSrc(thumb, 120)).toBe("/players/florian-wirtz.jpg");
    expect(commonsImageSrc(original, 500)).toBe("/players/florian-wirtz.jpg");
  });

  it("커먼즈가 아니거나 잘못된 주소는 null", () => {
    expect(
      commonsImageSrc("https://example.com/wikipedia/commons/a.jpg", 120),
    ).toBeNull();
    expect(
      commonsImageSrc(
        "http://upload.wikimedia.org/wikipedia/commons/a/ab/A.jpg",
        120,
      ),
    ).toBeNull();
    expect(
      commonsImageSrc(
        "https://upload.wikimedia.org/wikipedia/en/a/ab/A.jpg",
        120,
      ),
    ).toBeNull();
    expect(commonsImageSrc("not a url", 120)).toBeNull();
    expect(commonsImageSrc(null, 120)).toBeNull();
  });
});
